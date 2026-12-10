import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchStats, getErrorMessage, isCanceled } from '../api';
import ProductImage from '../components/ProductImage';
import TrendChart from '../components/TrendChart';
import { ORDER_STATUSES, categoryLabel, formatPrice, formatRating } from '../data/catalog';
import { useSocketEvent } from '../realtime/context';

const PERIODS = [
  { days: 7, label: '7 дней', previous: 'прошлой неделе' },
  { days: 30, label: '30 дней', previous: 'прошлым 30 дням' },
  { days: 90, label: '90 дней', previous: 'прошлым 90 дням' },
  { days: 365, label: 'Год', previous: 'прошлому году' }
];

const METRICS = [
  { key: 'revenue', label: 'Выручка', format: formatPrice, axis: v => new Intl.NumberFormat('ru-RU', { notation: 'compact' }).format(v) },
  { key: 'orders', label: 'Заказы', format: v => `${v} шт.`, axis: v => String(v) },
  { key: 'items', label: 'Товары', format: v => `${v} шт.`, axis: v => String(v) }
];

const BUCKET_TITLE = { day: 'по дням', week: 'по неделям', month: 'по месяцам' };

const short = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthShort = new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' });
const monthLong = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayLong = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', weekday: 'short', timeZone: 'UTC' });
const integer = new Intl.NumberFormat('ru-RU');

const labelDates = (rows, bucket) => rows.map(row => {
  const date = new Date(`${row.date}T00:00:00Z`);
  if (bucket === 'month') return { ...row, short: monthShort.format(date), long: monthLong.format(date) };
  if (bucket === 'week') {
    const end = new Date(date.getTime() + 6 * 86400000);
    return { ...row, short: short.format(date), long: `Неделя ${short.format(date)} — ${short.format(end)}` };
  }
  return { ...row, short: short.format(date), long: dayLong.format(date) };
});

const ratingDomain = rows => {
  const values = rows.map(r => r.runningAvg).filter(v => v !== null);
  const min = Math.max(1, Math.floor((Math.min(...values, 5) - 0.25) * 2) / 2);
  const max = Math.min(5, Math.ceil((Math.max(...values, 1) + 0.25) * 2) / 2);
  const ticks = [];
  for (let v = min; v <= max + 0.001; v += 0.5) ticks.push(v);
  return { min, max, ticks };
};

const percentChange = (now, before) => (before ? ((now - before) / before) * 100 : null);

function Delta({ now, before, previous, absolute = false, digits = 0 }) {
  if (before === null || before === undefined || (!absolute && !before)) {
    return <span className="delta delta-none">не с чем сравнить</span>;
  }
  const change = absolute ? now - before : percentChange(now, before);
  const rounded = Number(change.toFixed(absolute ? 1 : digits));
  const kind = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  const text = absolute ? Math.abs(rounded).toLocaleString('ru-RU') : `${Math.abs(rounded).toLocaleString('ru-RU')}%`;
  return (
    <span className={`delta delta-${kind}`}>
      <span aria-hidden="true">{kind === 'up' ? '▲' : kind === 'down' ? '▼' : '●'}</span> {sign}{text}
      {previous && <span className="delta-note"> к {previous}</span>}
    </span>
  );
}

function Tile({ title, value, children }) {
  return (
    <div className="stat-tile">
      <span className="stat-title">{title}</span>
      <strong className="stat-value">{value}</strong>
      {children}
    </div>
  );
}

function BarList({ rows, max, label, value, caption }) {
  return (
    <ul className="bar-list">
      {rows.map(row => (
        <li key={label(row)}>
          <span className="bar-label">{label(row)}</span>
          <span className="bar-track" aria-hidden="true">
            <span className="bar-fill" style={{ width: `${max ? Math.max(2, (value(row) / max) * 100) : 0}%` }} />
          </span>
          <span className="bar-value">{caption(row)}</span>
        </li>
      ))}
    </ul>
  );
}

function ChartTable({ rows, columns }) {
  return (
    <details className="chart-data">
      <summary>Показать данными</summary>
      <div className="table-scroll">
        <table className="admin-table compact">
          <thead><tr>{columns.map(c => <th key={c.title} scope="col">{c.title}</th>)}</tr></thead>
          <tbody>
            {rows.map(row => <tr key={row.date}>{columns.map(c => <td key={c.title}>{c.cell(row)}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default function AdminStatsPage({ notify }) {
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState('revenue');
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchStats(days, controller.signal)
      .then(data => {
        setStats(data);
        setError('');
        setUpdatedAt(new Date());
      })
      .catch(err => {
        if (isCanceled(err)) return;
        setError(getErrorMessage(err));
        notify('error', `Не удалось загрузить статистику: ${getErrorMessage(err)}`);
      });
    return () => controller.abort();
  }, [days, reloadKey, notify]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const refresh = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setReloadKey(k => k + 1), 400);
  }, []);
  useSocketEvent('order:created', refresh);
  useSocketEvent('order:updated', refresh);
  useSocketEvent('order:deleted', refresh);

  const period = PERIODS.find(p => p.days === days);
  const header = (
    <div className="stats-header">
      <div>
        <h2>Статистика</h2>
        {stats && (
          <p className="muted small">
            {short.format(new Date(`${stats.period.from}T00:00:00Z`))} — {short.format(new Date(`${stats.period.to}T00:00:00Z`))}
            {updatedAt && ` · обновлено в ${updatedAt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}, следит за новыми заказами`}
          </p>
        )}
      </div>
      <div className="segmented" role="group" aria-label="Период">
        {PERIODS.map(p => (
          <button key={p.days} type="button" className={p.days === days ? 'active' : ''} aria-pressed={p.days === days} onClick={() => setDays(p.days)}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );

  if (!stats) {
    return (
      <div className="stats-page">
        <section className="card">{header}<p className={error ? 'error' : 'muted'}>{error || 'Загрузка…'}</p></section>
      </div>
    );
  }

  const { totals, previous, reviews } = stats;
  const sales = labelDates(stats.sales, stats.period.bucket);
  const reviewSeries = labelDates(reviews.series, stats.period.bucket);
  const chosen = METRICS.find(m => m.key === metric);
  const statusRows = Object.entries(stats.byStatus).map(([status, count]) => ({ status, count }));
  const statusMax = Math.max(...statusRows.map(r => r.count), 0);
  const categoryMax = Math.max(...stats.categories.map(c => c.revenue), 0);
  const ratingMax = Math.max(...reviews.distribution.map(d => d.count), 0);
  const ordersAll = statusRows.reduce((s, r) => s + r.count, 0);

  return (
    <div className="stats-page">
      <section className="card">
        {header}
        <div className="stat-tiles">
          <Tile title="Выручка" value={formatPrice(totals.revenue)}>
            <Delta now={totals.revenue} before={previous.revenue} previous={period.previous} />
          </Tile>
          <Tile title="Заказы" value={integer.format(totals.orders)}>
            <Delta now={totals.orders} before={previous.orders} previous={period.previous} />
          </Tile>
          <Tile title="Продано товаров" value={`${integer.format(totals.items)} шт.`}>
            <Delta now={totals.items} before={previous.items} previous={period.previous} />
          </Tile>
          <Tile title="Средний чек" value={formatPrice(totals.avgOrder)}>
            <Delta now={totals.avgOrder} before={previous.avgOrder} previous={period.previous} />
          </Tile>
          <Tile title="Покупатели" value={integer.format(totals.customers)}>
            <Delta now={totals.customers} before={previous.customers} previous={period.previous} />
          </Tile>
          <Tile title="Средняя оценка" value={reviews.avg === null ? '—' : `★ ${formatRating(reviews.avg)}`}>
            {reviews.avg === null
              ? <span className="delta delta-none">отзывов за период нет</span>
              : <Delta now={reviews.avg} before={reviews.prevAvg} previous={period.previous} absolute />}
          </Tile>
        </div>
      </section>

      <section className="card">
        <div className="stats-section-head">
          <h3>{chosen.label} {BUCKET_TITLE[stats.period.bucket]}</h3>
          <div className="segmented segmented-sm" role="group" aria-label="Показатель">
            {METRICS.map(m => (
              <button key={m.key} type="button" className={m.key === metric ? 'active' : ''} aria-pressed={m.key === metric} onClick={() => setMetric(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <TrendChart
          data={sales}
          value={row => row[metric]}
          format={chosen.format}
          formatAxis={chosen.axis}
          label={`${chosen.label} ${BUCKET_TITLE[stats.period.bucket]}`}
          empty="За этот период заказов нет"
          tooltip={row => (
            <>
              <span>Выручка: {formatPrice(row.revenue)}</span>
              <span>Заказов: {row.orders}</span>
              <span>Товаров: {row.items} шт.</span>
            </>
          )}
        />
        <p className="muted small">Отменённые заказы не учитываются{totals.cancelled ? ` (за период отменено ${totals.cancelled})` : ''}.</p>
        <ChartTable
          rows={sales}
          columns={[
            { title: 'Период', cell: r => r.long },
            { title: 'Выручка', cell: r => formatPrice(r.revenue) },
            { title: 'Заказы', cell: r => r.orders },
            { title: 'Товары', cell: r => r.items }
          ]}
        />
      </section>

      <div className="stats-grid">
        <section className="card">
          <h3>Лидеры продаж</h3>
          {stats.topProducts.length === 0 ? <p className="muted">Продаж за период нет</p> : (
            <table className="admin-table compact top-products">
              <thead>
                <tr><th scope="col">Товар</th><th scope="col">Продано</th><th scope="col">Выручка</th><th scope="col">Динамика</th></tr>
              </thead>
              <tbody>
                {stats.topProducts.map(p => (
                  <tr key={p.productId}>
                    <td>
                      <Link to={`/products/${p.productId}`} className="stats-product">
                        <ProductImage src={p.imageUrl} alt="" category={p.category} />
                        <span>{p.title}</span>
                      </Link>
                    </td>
                    <td>{p.quantity} шт.</td>
                    <td>{formatPrice(p.revenue)}</td>
                    <td>{p.prevRevenue ? <Delta now={p.revenue} before={p.prevRevenue} /> : <span className="delta delta-none">{previous.orders ? 'не продавался раньше' : 'не с чем сравнить'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h3>Выручка по категориям</h3>
          {stats.categories.length === 0 ? <p className="muted">Продаж за период нет</p> : (
            <BarList
              rows={stats.categories}
              max={categoryMax}
              label={c => categoryLabel(c.category)}
              value={c => c.revenue}
              caption={c => `${formatPrice(c.revenue)} · ${c.quantity} шт.`}
            />
          )}
          <h3 className="stats-subtitle">Заказы по статусам</h3>
          <BarList
            rows={statusRows}
            max={statusMax}
            label={r => ORDER_STATUSES[r.status]}
            value={r => r.count}
            caption={r => `${r.count}${ordersAll ? ` · ${Math.round((r.count / ordersAll) * 100)}%` : ''}`}
          />
        </section>
      </div>

      <div className="stats-grid">
        <section className="card">
          <div className="stats-section-head">
            <h3>Средняя оценка отзывов</h3>
            <span className="muted small">
              {reviews.count} {reviews.count === 1 ? 'отзыв' : 'отзывов'} за период
              {reviews.prevCount ? `, до этого ${reviews.prevCount}` : ''} · за всё время ★ {formatRating(reviews.overallAvg ?? 0)} ({reviews.total})
            </span>
          </div>
          <p className="muted small chart-caption">Средняя оценка всех отзывов на каждую дату — линия показывает, куда движется рейтинг магазина.</p>
          <TrendChart
            data={reviewSeries}
            value={row => (reviews.total ? row.runningAvg : null)}
            format={v => `★ ${formatRating(v)}`}
            formatAxis={v => v.toLocaleString('ru-RU')}
            domain={ratingDomain(reviewSeries)}
            label="Средняя оценка отзывов нарастающим итогом"
            empty="За этот период отзывов нет"
            tooltip={row => (
              <>
                <span>Средняя на эту дату: ★ {formatRating(row.runningAvg)}</span>
                <span>Новых отзывов: {row.count}{row.avg === null ? '' : `, их средняя ★ ${formatRating(row.avg)}`}</span>
              </>
            )}
          />
          <ChartTable
            rows={reviewSeries}
            columns={[
              { title: 'Период', cell: r => r.long },
              { title: 'Средняя на дату', cell: r => formatRating(r.runningAvg) },
              { title: 'Новых отзывов', cell: r => r.count },
              { title: 'Их средняя', cell: r => (r.avg === null ? '—' : formatRating(r.avg)) }
            ]}
          />
        </section>

        <section className="card">
          <h3>Оценки за период</h3>
          <BarList
            rows={[...reviews.distribution].reverse()}
            max={ratingMax}
            label={d => `${d.rating} ★`}
            value={d => d.count}
            caption={d => String(d.count)}
          />
        </section>
      </div>

      <section className="card">
        <h3>Отзывы по товарам</h3>
        {reviews.products.length === 0 ? <p className="muted">Отзывов пока нет</p> : (
          <div className="table-wide">
            <table className="admin-table compact">
              <thead>
                <tr>
                  <th scope="col">Товар</th>
                  <th scope="col">Средняя</th>
                  <th scope="col">Всего отзывов</th>
                  <th scope="col">За период</th>
                  <th scope="col">Тенденция</th>
                </tr>
              </thead>
              <tbody>
                {reviews.products.map(p => (
                  <tr key={p.productId}>
                    <td>
                      <Link to={`/products/${p.productId}#reviews`} className="stats-product">
                        <ProductImage src={p.imageUrl} alt="" />
                        <span>{p.title}</span>
                      </Link>
                    </td>
                    <td>★ {formatRating(p.avg)}</td>
                    <td>{p.count}</td>
                    <td>{p.recentCount ? `${p.recentCount} · ★ ${formatRating(p.recentAvg)}` : '—'}</td>
                    <td>
                      {p.recentAvg !== null && p.beforeAvg !== null
                        ? <Delta now={p.recentAvg} before={p.beforeAvg} absolute />
                        : <span className="delta delta-none">{p.recentCount ? 'первые отзывы' : 'новых отзывов нет'}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">Тенденция — разница между средней оценкой за период и средней оценкой до него.</p>
      </section>

      <div className="stats-grid">
        <section className="card">
          <h3>Сейчас в корзинах</h3>
          <p className="stat-value">{formatPrice(stats.carts.value)}</p>
          <p className="muted">
            {stats.carts.items} шт. у {stats.carts.customers} {stats.carts.customers === 1 ? 'покупателя' : 'покупателей'} — товары забронированы, но ещё не оформлены
          </p>
        </section>
        <section className="card">
          <h3>Заканчиваются на складе</h3>
          {stats.lowStock.length === 0 ? <p className="muted">Всего достаточно</p> : (
            <ul className="low-stock">
              {stats.lowStock.map(p => (
                <li key={p.productId}>
                  <Link to={`/products/${p.productId}`}>{p.title}</Link>
                  <span className={p.stock === 0 ? 'delta delta-down' : 'muted'}>
                    {p.stock === 0 ? 'нет в наличии' : `${p.stock} шт.`}
                    {p.soldOutVariants > 0 && p.stock > 0 ? ` · закончились вариантов: ${p.soldOutVariants}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

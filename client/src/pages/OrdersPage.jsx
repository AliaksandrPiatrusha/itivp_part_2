import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import OrderDetails from '../components/OrderDetails';
import SupportChat from '../components/SupportChat';
import { ORDER_STATUSES, formatPrice } from '../data/catalog';
import useOrders from '../hooks/useOrders';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function OrdersPage({ notify }) {
  const { orders, status, loadError, reload, isAdmin, setOrderStatus, saveOrder, removeOrder } = useOrders(notify);
  const [openId, setOpenId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    const previous = document.title;
    document.title = `${isAdmin ? 'Все заказы' : 'Мои заказы'} — MyBasket`;
    return () => {
      document.title = previous;
    };
  }, [isAdmin]);

  const visible = statusFilter === 'all' ? orders : orders.filter(o => o.status === statusFilter);

  let content;
  if (status === 'loading') {
    content = <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка заказов…</p>;
  } else if (status === 'error') {
    content = (
      <div className="placeholder placeholder-error" role="alert">
        <span>Не удалось загрузить заказы. {loadError}</span>
        <button type="button" className="btn btn-primary" onClick={reload}>Повторить</button>
      </div>
    );
  } else if (orders.length === 0) {
    content = <p className="placeholder">Заказов пока нет. <Link to="/">Перейти в каталог</Link></p>;
  } else if (visible.length === 0) {
    content = <p className="placeholder">Нет заказов с таким статусом</p>;
  } else {
    content = (
      <ul className="order-list">
        {visible.map(order => (
          <li key={order.id} className="order">
            <div className="order-head">
              <strong>№{order.id}</strong>
              <span>{formatPrice(order.total)}</span>
            </div>
            <span className="muted">
              {dateFormat.format(new Date(order.createdAt))}
              {isAdmin ? ` · ${order.customer.name} · ${order.customer.email}` : ''}
            </span>
            {isAdmin ? (
              <select
                value={order.status}
                onChange={e => setOrderStatus(order.id, e.target.value)}
                aria-label={`Статус заказа ${order.id}`}
              >
                {Object.entries(ORDER_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            ) : (
              <span className={`order-status status-${order.status}`}>{ORDER_STATUSES[order.status]}</span>
            )}
            <button
              type="button"
              className="link order-toggle"
              onClick={() => setOpenId(id => (id === order.id ? null : order.id))}
              aria-expanded={openId === order.id}
            >
              {openId === order.id ? 'Скрыть' : 'Подробнее'}
            </button>
            {openId === order.id && (
              <OrderDetails
                orderId={order.id}
                latest={order}
                isAdmin={isAdmin}
                onSave={saveOrder}
                onDelete={removeOrder}
              />
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="layout">
      <section className="card">
        <div className="list-header">
          <h2>{isAdmin ? 'Все заказы' : 'Мои заказы'}</h2>
          <span className="save-status">{status === 'ready' ? `${orders.length} шт.` : ''}</span>
        </div>
        <div className="toolbar toolbar-2">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label="Фильтр по статусу">
            <option value="all">Все статусы</option>
            {Object.entries(ORDER_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" className="btn" onClick={reload} disabled={status === 'loading'}>Обновить</button>
        </div>
        {content}
      </section>
      <aside className="side-column">
        <SupportChat notify={notify} />
      </aside>
    </div>
  );
}

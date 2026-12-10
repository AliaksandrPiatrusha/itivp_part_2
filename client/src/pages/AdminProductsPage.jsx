import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createColor, createProduct, deleteProduct, fetchProducts, getErrorMessage, getStatus, isCanceled, updateProduct } from '../api';
import PhotoField from '../components/PhotoField';
import ProductImage from '../components/ProductImage';
import { CATEGORIES, categoryLabel, formatPrice, formatRating } from '../data/catalog';
import { useColors } from '../context/colorsContext';
import { IMAGE_URL_RE, colorHex, palette, photoOf, stockOf } from '../data/colors';
import useDebounce from '../hooks/useDebounce';

const PAGE_SIZE = 10;
const MAX_COLORS = 10;
const PHOTO_ERROR = 'путь вида /products/foto.jpg или ссылка http(s)://';

const EMPTY_FORM = {
  title: '',
  category: CATEGORIES[0].value,
  sizes: '',
  colors: '',
  description: '',
  imageUrl: '',
  colorImages: {},
  price: '',
  variantStock: {},
  discountPercent: '0'
};

const toForm = product => ({
  title: product.title,
  category: product.category,
  sizes: product.sizes.join(', '),
  colors: product.colors.join(', '),
  description: product.description || '',
  imageUrl: product.imageUrl || '',
  colorImages: { ...product.colorImages },
  price: String(product.price),
  variantStock: Object.fromEntries((product.colors.length ? product.colors : ['']).map(c =>
    [c, Object.fromEntries(product.sizes.map(s => [s, String(product.variantStock?.[c]?.[s] ?? 0)]))])),
  discountPercent: String(product.discountPercent ?? 0)
});

const splitList = value => value.split(',').map(s => s.trim()).filter(Boolean);

const parseForm = form => {
  const title = form.title.trim();
  const sizes = splitList(form.sizes);
  const colors = splitList(form.colors.toLowerCase());
  const description = form.description.trim();
  const imageUrl = form.imageUrl.trim();
  const price = Number(form.price);
  const discountPercent = Number(form.discountPercent);

  if (!title) return { error: 'Укажите название товара' };
  if (title.length > 120) return { error: 'Название не длиннее 120 символов' };
  if (sizes.length === 0) return { error: 'Укажите хотя бы один размер' };
  if (colors.length > MAX_COLORS) return { error: `Не больше ${MAX_COLORS} цветов` };
  if (new Set(colors).size !== colors.length) return { error: 'Цвета не должны повторяться' };
  if (colors.some(c => c.length > 30)) return { error: 'Название цвета не длиннее 30 символов' };
  if (description.length > 2000) return { error: 'Описание не длиннее 2000 символов' };
  if (imageUrl && !IMAGE_URL_RE.test(imageUrl)) return { error: `Основное фото: ${PHOTO_ERROR}` };
  const colorImages = {};
  for (const color of colors) {
    const url = (form.colorImages[color] || '').trim();
    if (url && !IMAGE_URL_RE.test(url)) return { error: `Фото цвета «${color}»: ${PHOTO_ERROR}` };
    if (url) colorImages[color] = url;
  }
  if (!Number.isFinite(price) || price <= 0) return { error: 'Цена должна быть положительным числом' };
  const variantStock = {};
  for (const color of colors.length ? colors : ['']) {
    variantStock[color] = {};
    for (const size of sizes) {
      const count = Number(form.variantStock[color]?.[size] || 0);
      if (!Number.isInteger(count) || count < 0) {
        return { error: `Остаток ${color ? `«${color}», ` : ''}размер ${size}: целое неотрицательное число` };
      }
      variantStock[color][size] = count;
    }
  }
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    return { error: 'Скидка должна быть целым числом от 0 до 100' };
  }
  return { data: { title, category: form.category, sizes, colors, description, imageUrl, colorImages, price, variantStock, discountPercent } };
};

export default function AdminProductsPage({ notify }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState({ key: null, status: 'loading', items: [], total: 0, error: null });
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [newColor, setNewColor] = useState({ name: '', hex: '#9b9ea6' });
  const [creatingColor, setCreatingColor] = useState(false);
  const { colors: catalog, apply: applyColors } = useColors();

  const debouncedSearch = useDebounce(search.trim(), 400);
  const requestKey = `${debouncedSearch}|${category}|${page}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    const key = `${debouncedSearch}|${category}|${page}|${reloadKey}`;
    fetchProducts({ search: debouncedSearch, category, sort: 'new', limit: PAGE_SIZE, offset: page * PAGE_SIZE }, controller.signal)
      .then(({ items, total }) => setLoaded({ key, status: 'ready', items, total, error: null }))
      .catch(error => {
        if (!isCanceled(error)) setLoaded({ key, status: 'error', items: [], total: 0, error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [debouncedSearch, category, page, reloadKey]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Управление товарами — MyBasket';
    return () => {
      document.title = previous;
    };
  }, []);

  const state = loaded.key === requestKey ? loaded : { ...loaded, status: loaded.key ? 'refreshing' : 'loading' };
  const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
  const reload = () => setReloadKey(k => k + 1);

  const changeSearch = value => {
    setSearch(value);
    setPage(0);
  };

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const startEdit = product => {
    setEditingId(product.id);
    setForm(toForm(product));
    setFormError(null);
  };

  const handleChange = e => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  const setImageUrl = value => setForm(prev => ({ ...prev, imageUrl: value }));
  const setVariantStock = (color, size, value) =>
    setForm(prev => ({ ...prev, variantStock: { ...prev.variantStock, [color]: { ...prev.variantStock[color], [size]: value } } }));
  const setColorImage = (color, value) =>
    setForm(prev => ({ ...prev, colorImages: { ...prev.colorImages, [color]: value } }));

  const removeColor = color => {
    const list = splitList(form.colors.toLowerCase());
    const rest = list.filter(c => c !== color);
    const left = splitList(form.sizes).reduce((sum, s) => sum + (Number(form.variantStock[color]?.[s]) || 0), 0);
    const mainLost = color === list[0] && form.imageUrl && !form.colorImages[rest[0]];
    const warnings = [
      left > 0 ? `остаток ${left} шт. будет удалён` : '',
      form.colorImages[color] ? 'фото этого цвета будет удалено' : '',
      mainLost ? `основное фото снято в этом цвете — замените его фото цвета «${rest[0]}»` : '',
      editingId ? 'позиции этого цвета после сохранения исчезнут из корзин покупателей' : ''
    ].filter(Boolean);
    const question = `Удалить цвет «${color}»?${warnings.length ? `\n\n— ${warnings.join(';\n— ')}.` : ''}`;
    if (!window.confirm(question)) return;
    setForm(prev => {
      const variantStock = { ...prev.variantStock };
      const colorImages = { ...prev.colorImages };
      delete variantStock[color];
      delete colorImages[color];
      let { imageUrl } = prev;
      if (color === list[0] && rest[0] && colorImages[rest[0]]) {
        imageUrl = colorImages[rest[0]];
        delete colorImages[rest[0]];
      }
      return { ...prev, colors: rest.join(', '), variantStock, colorImages, imageUrl };
    });
  };

  const knownColors = catalog.length ? catalog : palette().map(name => ({ name, hex: colorHex(name) }));

  const changeNewColorName = name => {
    const known = knownColors.find(c => c.name === name.trim().toLowerCase());
    setNewColor(prev => ({ name, hex: known ? known.hex : prev.hex }));
  };

  const handleAddColor = async () => {
    const name = newColor.name.trim().toLowerCase();
    if (!name) return;
    if (previewColors.includes(name)) {
      notify('error', `Цвет «${name}» уже есть у товара`);
      return;
    }
    if (!knownColors.some(c => c.name === name)) {
      setCreatingColor(true);
      try {
        const created = await createColor({ name, hex: newColor.hex });
        applyColors([...catalog.filter(c => c.name !== created.name), created]);
      } catch (err) {
        if (getStatus(err) !== 409) {
          notify('error', `Не удалось добавить цвет: ${getErrorMessage(err)}`);
          return;
        }
      } finally {
        setCreatingColor(false);
      }
    }
    setForm(prev => ({ ...prev, colors: [...splitList(prev.colors.toLowerCase()), name].join(', ') }));
    setNewColor({ name: '', hex: '#9b9ea6' });
  };

  const handleSubmit = async e => {
    e.preventDefault();
    const { data, error } = parseForm(form);
    if (error) {
      setFormError(error);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        const updated = await updateProduct(editingId, data);
        setLoaded(prev => ({ ...prev, items: prev.items.map(p => (p.id === updated.id ? { ...p, ...updated } : p)) }));
        notify('success', `Товар «${updated.title}» сохранён`);
      } else {
        const created = await createProduct(data);
        notify('success', `Товар «${created.title}» добавлен`);
        setPage(0);
        reload();
      }
      startCreate();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async product => {
    if (!window.confirm(`Удалить товар «${product.title}»?`)) return;
    setDeletingId(product.id);
    try {
      await deleteProduct(product.id);
      if (editingId === product.id) startCreate();
      notify('success', `Товар «${product.title}» удалён`);
      if (state.items.length === 1 && page > 0) setPage(p => p - 1);
      else reload();
    } catch (err) {
      notify('error', `Не удалось удалить товар: ${getErrorMessage(err)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const previewColors = splitList(form.colors.toLowerCase());
  const previewSizes = splitList(form.sizes);
  const stockRows = previewColors.length ? previewColors : [''];

  return (
    <div className="admin-layout">
      <section className="card">
        <div className="list-header">
          <h2>Товары <span className="muted">{state.status === 'ready' ? state.total : ''}</span></h2>
          <button type="button" className="link" onClick={reload}>Обновить</button>
        </div>
        <div className="toolbar toolbar-2">
          <input
            type="search"
            value={search}
            onChange={e => changeSearch(e.target.value)}
            placeholder="Поиск по названию, описанию или цвету"
            aria-label="Поиск товаров"
          />
          <select value={category} onChange={e => { setCategory(e.target.value); setPage(0); }} aria-label="Категория">
            <option value="">Все категории</option>
            {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>

        {state.status === 'loading' && (
          <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка товаров…</p>
        )}
        {state.status === 'error' && (
          <div className="placeholder placeholder-error" role="alert">
            <span>Не удалось загрузить товары. {state.error}</span>
            <button type="button" className="btn btn-primary" onClick={reload}>Повторить</button>
          </div>
        )}
        {state.status !== 'loading' && state.status !== 'error' && state.items.length === 0 && (
          <p className="placeholder">Товары не найдены</p>
        )}

        {state.status !== 'loading' && state.items.length > 0 && (
          <div className={`table-wrap ${state.status === 'refreshing' ? 'is-loading' : ''}`}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Товар</th>
                  <th scope="col">Цвета</th>
                  <th scope="col">Рейтинг</th>
                  <th scope="col" className="num">Остаток</th>
                  <th scope="col" className="num">Цена</th>
                  <th scope="col"><span className="visually-hidden">Действия</span></th>
                </tr>
              </thead>
              <tbody>
                {state.items.map(product => (
                  <tr key={product.id} className={editingId === product.id ? 'selected' : ''}>
                    <td>
                      <div className="admin-product">
                        <Link to={`/products/${product.id}`} className="admin-thumb" aria-hidden="true" tabIndex={-1}>
                          <ProductImage src={photoOf(product, product.colors[0])} category={product.category} title={product.title} color={product.colors[0]} />
                        </Link>
                        <div>
                          <Link to={`/products/${product.id}`} className="plain-link"><strong>{product.title}</strong></Link>
                          <span className="muted">{categoryLabel(product.category)} · {product.sizes.join(', ')}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="color-dots">
                        {product.colors.length === 0 && <span className="muted">—</span>}
                        {product.colors.map(c => (
                          <span key={c} className="swatch swatch-static swatch-xs" title={c} style={{ '--swatch': colorHex(c) }} />
                        ))}
                      </span>
                    </td>
                    <td>{product.reviewsCount ? `★ ${formatRating(product.rating)} (${product.reviewsCount})` : <span className="muted">—</span>}</td>
                    <td className={`num ${product.stock < 1 ? 'text-danger' : ''}`}>
                      {product.stock}
                      {product.colors.length > 1 && product.colors.map(c => (
                        <span key={c} className="stock-split">{c} {stockOf(product, c)}</span>
                      ))}
                    </td>
                    <td className="num">{formatPrice(product.price)}</td>
                    <td>
                      <div className="item-actions">
                        <button type="button" className="btn btn-sm" onClick={() => startEdit(product)}>Изменить</button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(product)}
                          disabled={deletingId === product.id}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {state.total > PAGE_SIZE && (
          <nav className="pagination" aria-label="Страницы">
            <button type="button" className="btn btn-sm" onClick={() => setPage(p => p - 1)} disabled={page === 0}>‹ Назад</button>
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`btn btn-sm ${i === page ? 'btn-primary' : ''}`}
                aria-current={i === page ? 'page' : undefined}
                onClick={() => setPage(i)}
              >
                {i + 1}
              </button>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => setPage(p => p + 1)} disabled={page >= pages - 1}>Вперёд ›</button>
          </nav>
        )}
      </section>

      <aside className="side-column">
        <form className="card product-form" onSubmit={handleSubmit} noValidate>
          <div className="list-header">
            <h2>{editingId ? `Товар №${editingId}` : 'Новый товар'}</h2>
            {editingId && <button type="button" className="link" onClick={startCreate}>Отмена</button>}
          </div>
          <label className="field">Название
            <input name="title" value={form.title} onChange={handleChange} maxLength={120} required />
          </label>
          <label className="field">Категория
            <select name="category" value={form.category} onChange={handleChange}>
              {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label className="field">Размеры через запятую
            <input name="sizes" value={form.sizes} onChange={handleChange} placeholder="S, M, L" required />
          </label>
          <fieldset className="photo-fieldset colors-fieldset">
            <legend>Цвета товара</legend>
            {previewColors.length === 0 && (
              <p className="muted small">Цветов пока нет — остаток ведётся только по размерам.</p>
            )}
            {previewColors.length > 0 && (
              <ul className="product-colors">
                {previewColors.map((color, index) => (
                  <li key={color}>
                    <span className="swatch swatch-static" style={{ '--swatch': colorHex(color) }} />
                    <span className="product-color-name">{color}</span>
                    {index === 0 && <span className="badge">основной</span>}
                    <button
                      type="button"
                      className="remove-color"
                      onClick={() => removeColor(color)}
                      aria-label={`Удалить цвет «${color}»`}
                      title={`Удалить цвет «${color}»`}
                    >×</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="palette-new">
              <input
                type="color"
                value={newColor.hex}
                onChange={e => setNewColor(prev => ({ ...prev, hex: e.target.value }))}
                aria-label="Оттенок цвета"
              />
              <input
                type="text"
                list="known-colors"
                value={newColor.name}
                onChange={e => changeNewColorName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddColor(); } }}
                placeholder="Цвет, например «синий»"
                maxLength={30}
                aria-label="Название цвета"
              />
              <datalist id="known-colors">
                {knownColors.filter(c => !previewColors.includes(c.name)).map(c => <option key={c.name} value={c.name} />)}
              </datalist>
              <button type="button" className="btn btn-sm" onClick={handleAddColor} disabled={creatingColor || !newColor.name.trim()}>
                Добавить цвет
              </button>
            </div>
            <p className="muted small">Выберите цвет из подсказок или впишите новый и задайте оттенок. Первый цвет — основной, к нему относится основное фото.</p>
          </fieldset>
          <label className="field">Описание
            <textarea name="description" value={form.description} onChange={handleChange} rows={4} maxLength={2000} />
          </label>
          <fieldset className="photo-fieldset">
            <legend>Фотографии</legend>
            <PhotoField
              label={previewColors[0] ? `Основное фото (цвет «${previewColors[0]}»)` : 'Основное фото'}
              value={form.imageUrl}
              onChange={setImageUrl}
              category={form.category}
              title={form.title}
              color={previewColors[0]}
            />
            {previewColors.length > 1 && (
              <p className="muted small">Для остальных цветов можно загрузить своё фото, иначе покупатель увидит основное.</p>
            )}
            {previewColors.slice(1).map(color => (
              <PhotoField
                key={color}
                compact
                label={`Цвет «${color}»`}
                value={form.colorImages[color] || ''}
                onChange={value => setColorImage(color, value)}
                category={form.category}
                title={form.title}
                color={color}
              />
            ))}
          </fieldset>
          <div className="form-row">
            <label className="field">Цена, BYN
              <input name="price" type="number" min="0.01" step="0.01" value={form.price} onChange={handleChange} required />
            </label>

            <label className="field">Скидка, %
              <input name="discountPercent" type="number" min="0" max="100" step="1" value={form.discountPercent} onChange={handleChange} />
            </label>
          </div>
          {previewSizes.length > 0 && (
            <fieldset className="photo-fieldset">
              <legend>Остаток по цветам и размерам · всего {stockRows.reduce((sum, c) => sum + previewSizes.reduce((s, size) => s + (Number(form.variantStock[c]?.[size]) || 0), 0), 0)} шт.</legend>
              <table className="stock-matrix">
                <thead>
                  <tr>
                    <th scope="col"><span className="visually-hidden">Цвет</span></th>
                    {previewSizes.map(size => <th key={size} scope="col">{size}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {stockRows.map(color => (
                    <tr key={color || 'all'}>
                      <th scope="row">
                        {color ? (
                          <span className="item-color">
                            <span className="swatch swatch-static swatch-xs" style={{ '--swatch': colorHex(color) }} />
                            {color}
                          </span>
                        ) : 'Остаток'}
                      </th>
                      {previewSizes.map(size => (
                        <td key={size}>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.variantStock[color]?.[size] ?? ''}
                            placeholder="0"
                            onChange={e => setVariantStock(color, size, e.target.value)}
                            aria-label={`Остаток${color ? ` «${color}»` : ''}, размер ${size}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </fieldset>
          )}          {formError && <p className="error" role="alert">{formError}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
            {editingId ? 'Сохранить' : 'Добавить товар'}
          </button>
        </form>
      </aside>
    </div>
  );
}

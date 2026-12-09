import { useEffect, useState } from 'react';
import { createProduct, deleteProduct, fetchProducts, getErrorMessage, isCanceled, updateProduct } from '../api';
import { CATEGORIES, categoryLabel, formatPrice } from '../data/catalog';
import useDebounce from '../hooks/useDebounce';

const EMPTY_FORM = { title: '', category: CATEGORIES[0].value, sizes: '', color: '', price: '', stock: '0', discountPercent: '0' };

const toForm = product => ({
  title: product.title,
  category: product.category,
  sizes: product.sizes.join(', '),
  color: product.color || '',
  price: String(product.price),
  stock: String(product.stock),
  discountPercent: String(product.discountPercent ?? 0)
});

const parseForm = form => {
  const title = form.title.trim();
  const sizes = form.sizes.split(',').map(s => s.trim()).filter(Boolean);
  const price = Number(form.price);
  const stock = Number(form.stock);
  const discountPercent = Number(form.discountPercent);

  if (!title) return { error: 'Укажите название товара' };
  if (title.length > 120) return { error: 'Название не длиннее 120 символов' };
  if (sizes.length === 0) return { error: 'Укажите хотя бы один размер' };
  if (!Number.isFinite(price) || price <= 0) return { error: 'Цена должна быть положительным числом' };
  if (!Number.isInteger(stock) || stock < 0) return { error: 'Остаток должен быть целым неотрицательным числом' };
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    return { error: 'Скидка должна быть целым числом от 0 до 100' };
  }
  return { data: { title, category: form.category, sizes, color: form.color.trim(), price, stock, discountPercent } };
};

export default function AdminProductsPage({ notify }) {
  const [search, setSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState({ key: null, status: 'loading', items: [], error: null });
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const debouncedSearch = useDebounce(search.trim(), 400);
  const requestKey = `${debouncedSearch}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    fetchProducts({ search: debouncedSearch, limit: 100 }, controller.signal)
      .then(({ items }) => setLoaded({ key: requestKey, status: 'ready', items, error: null }))
      .catch(error => {
        if (!isCanceled(error)) setLoaded({ key: requestKey, status: 'error', items: [], error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [debouncedSearch, requestKey]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Управление товарами — MyBasket';
    return () => {
      document.title = previous;
    };
  }, []);

  const state = loaded.key === requestKey ? loaded : { ...loaded, status: 'loading' };
  const setState = updater => setLoaded(prev => ({ ...updater(prev), key: prev.key }));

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
        setState(prev => ({ ...prev, items: prev.items.map(p => (p.id === updated.id ? updated : p)) }));
        notify('success', `Товар «${updated.title}» сохранён`);
      } else {
        const created = await createProduct(data);
        setState(prev => ({ ...prev, items: [...prev.items, created] }));
        notify('success', `Товар «${created.title}» добавлен`);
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
      setState(prev => ({ ...prev, items: prev.items.filter(p => p.id !== product.id) }));
      if (editingId === product.id) startCreate();
      notify('success', `Товар «${product.title}» удалён`);
    } catch (err) {
      notify('error', `Не удалось удалить товар: ${getErrorMessage(err)}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="layout">
      <section className="card">
        <div className="list-header">
          <h2>Товары</h2>
          <button type="button" className="link" onClick={() => setReloadKey(k => k + 1)}>Обновить</button>
        </div>
        <div className="toolbar toolbar-1">
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Поиск по названию или цвету"
            aria-label="Поиск товаров"
          />
        </div>

        {state.status === 'loading' && (
          <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка товаров…</p>
        )}
        {state.status === 'error' && (
          <div className="placeholder placeholder-error" role="alert">
            <span>Не удалось загрузить товары. {state.error}</span>
            <button type="button" className="btn btn-primary" onClick={() => setReloadKey(k => k + 1)}>Повторить</button>
          </div>
        )}
        {state.status === 'ready' && state.items.length === 0 && <p className="placeholder">Товары не найдены</p>}

        {state.status === 'ready' && state.items.length > 0 && (
          <ul className="cart-items">
            {state.items.map(product => (
              <li key={product.id} className={`cart-item admin-row ${editingId === product.id ? 'selected' : ''}`}>
                <div className="item-main">
                  <h3>{product.title}</h3>
                  <span className="muted">
                    {categoryLabel(product.category)} · {product.sizes.join(', ')}{product.color ? ` · ${product.color}` : ''}
                  </span>
                </div>
                <span className="muted">остаток {product.stock}</span>
                <span className="item-total">{formatPrice(product.price)}</span>
                <div className="item-actions">
                  <button type="button" className="btn" onClick={() => startEdit(product)}>Изменить</button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => handleDelete(product)}
                    disabled={deletingId === product.id}
                  >
                    Удалить
                  </button>
                </div>
              </li>
            ))}
          </ul>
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
          <label className="field">Цвет
            <input name="color" value={form.color} onChange={handleChange} maxLength={50} />
          </label>
          <div className="form-row">
            <label className="field">Цена, BYN
              <input name="price" type="number" min="0.01" step="0.01" value={form.price} onChange={handleChange} required />
            </label>
            <label className="field">Остаток
              <input name="stock" type="number" min="0" step="1" value={form.stock} onChange={handleChange} />
            </label>
            <label className="field">Скидка, %
              <input name="discountPercent" type="number" min="0" max="100" step="1" value={form.discountPercent} onChange={handleChange} />
            </label>
          </div>
          {formError && <p className="error" role="alert">{formError}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
            {editingId ? 'Сохранить' : 'Добавить товар'}
          </button>
        </form>
      </aside>
    </div>
  );
}

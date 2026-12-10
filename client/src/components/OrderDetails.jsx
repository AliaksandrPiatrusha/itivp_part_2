import { useEffect, useState } from 'react';
import { fetchOrder, getErrorMessage, isCanceled } from '../api';
import { ORDER_STATUSES, formatPrice } from '../data/catalog';
import ProductImage from './ProductImage';

const ADDRESS_PREFIX_RE = /^(г\.|ул\.)/i;

const toForm = order => ({ name: order.customer.name, address: order.customer.address, status: order.status });

const isSameForm = (a, b) => a.name === b.name && a.address === b.address && a.status === b.status;

export default function OrderDetails({ orderId, latest, isAdmin, onSave, onDelete }) {
  const [state, setState] = useState({ status: 'loading', order: null, error: null });
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const current = state.order;
  const isNewer = current && latest && new Date(latest.updatedAt) > new Date(current.updatedAt);
  if (isNewer && !busy && isSameForm(form, toForm(current))) {
    setState(prev => ({ ...prev, order: latest }));
    setForm(toForm(latest));
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchOrder(orderId, controller.signal)
      .then(order => {
        setState({ status: 'ready', order, error: null });
        setForm(toForm(order));
      })
      .catch(error => {
        if (!isCanceled(error)) setState({ status: 'error', order: null, error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [orderId]);

  if (state.status === 'loading') {
    return <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка заказа…</p>;
  }
  if (state.status === 'error') {
    return <p className="error" role="alert">Не удалось загрузить заказ: {state.error}</p>;
  }

  const { order } = state;

  const handleChange = e => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSave = async e => {
    e.preventDefault();
    const name = form.name.trim();
    const address = form.address.trim();
    if (!name || !address) {
      setFormError('Заполните имя и адрес');
      return;
    }
    if (!ADDRESS_PREFIX_RE.test(address)) {
      setFormError('Адрес должен начинаться с «г.» или «ул.»');
      return;
    }
    setFormError(null);
    setBusy(true);
    const saved = await onSave(order.id, {
      customer: { ...order.customer, name, address },
      items: order.items.map(({ productId, title, size, color, price, quantity }) => ({ productId, title, size, color, price, quantity })),
      status: form.status
    });
    setBusy(false);
    if (saved) {
      setState(prev => ({ ...prev, order: saved }));
      setForm(toForm(saved));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Удалить заказ №${order.id}?`)) return;
    setBusy(true);
    const ok = await onDelete(order.id);
    if (!ok) setBusy(false);
  };

  return (
    <div className="order-details">
      <ul className="order-items">
        {order.items.map(item => (
          <li key={item.id}>
            <span className="order-thumb" aria-hidden="true">
              <ProductImage src={item.imageUrl} category={item.category} title={item.title} color={item.color} />
            </span>
            <span className="order-item-text">
              {item.title}
              <span className="muted">{[item.color, `размер ${item.size}`].filter(Boolean).join(' · ')} · {item.quantity} шт. × {formatPrice(item.price)}</span>
            </span>
            <strong>{formatPrice(item.price * item.quantity)}</strong>
          </li>
        ))}
      </ul>
      <p className="muted">{order.customer.email}{order.customer.phone ? ` · ${order.customer.phone}` : ''}</p>

      {isAdmin ? (
        <form className="checkout-form" onSubmit={handleSave} noValidate>
          <input name="name" value={form.name} onChange={handleChange} aria-label="Имя получателя" />
          <input name="address" value={form.address} onChange={handleChange} aria-label="Адрес доставки" />
          <select name="status" value={form.status} onChange={handleChange} aria-label="Статус заказа">
            {Object.entries(ORDER_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {formError && <p className="error" role="alert">{formError}</p>}
          <div className="item-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>Сохранить</button>
            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={busy}>Удалить заказ</button>
          </div>
        </form>
      ) : (
        <p className="muted">Адрес: {order.customer.address}</p>
      )}
    </div>
  );
}

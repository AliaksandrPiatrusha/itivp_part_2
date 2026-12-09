import { useState } from 'react';
import { formatPrice } from '../data/catalog';
import useOrders, { ORDER_STATUSES } from '../hooks/useOrders';
import OrderDetails from './OrderDetails';

const VISIBLE_ORDERS = 8;
const ADDRESS_PREFIX_RE = /^(г\.|ул\.)/i;

const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function OrdersPanel({ notify, cartTotal, cartPositions, onCheckout }) {
  const { orders, status, busy, isAdmin, checkout, setOrderStatus, saveOrder, removeOrder } = useOrders(notify);
  const [openId, setOpenId] = useState(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  const addressError = address.trim() && !ADDRESS_PREFIX_RE.test(address.trim())
    ? 'Адрес должен начинаться с «г.» или «ул.»'
    : null;
  const canCheckout = cartPositions > 0 && name.trim() && address.trim() && !addressError && !busy;

  const handleSubmit = async e => {
    e.preventDefault();
    if (!canCheckout) return;
    const ok = await checkout({ name: name.trim(), address: address.trim() });
    if (ok) onCheckout();
  };

  return (
    <div className="card orders">
      <div className="list-header">
        <h2>{isAdmin ? 'Все заказы' : 'Мои заказы'}</h2>
        <span className="save-status">{status === 'ready' ? `${orders.length} шт.` : ''}</span>
      </div>

      <form className="checkout-form" onSubmit={handleSubmit}>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Имя получателя" aria-label="Имя получателя" />
        <input
          value={address}
          onChange={e => setAddress(e.target.value)}
          placeholder="г. Минск, ул. Независимости, 25"
          aria-label="Адрес доставки"
          aria-invalid={Boolean(addressError)}
        />
        {addressError && <p className="error" role="alert">{addressError}</p>}
        <button type="submit" className="btn btn-primary" disabled={!canCheckout}>
          {busy && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
          {cartPositions > 0 ? `Оформить заказ · ${formatPrice(cartTotal)}` : 'Корзина пуста'}
        </button>
      </form>

      {status === 'loading' && <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка…</p>}
      {status === 'ready' && orders.length === 0 && <p className="muted">Заказов пока нет</p>}

      <ul className="order-list">
        {orders.slice(0, VISIBLE_ORDERS).map(order => (
          <li key={order.id} className="order">
            <div className="order-head">
              <strong>№{order.id}</strong>
              <span>{formatPrice(order.total)}</span>
            </div>
            <span className="muted">
              {dateFormat.format(new Date(order.createdAt))}
              {isAdmin ? ` · ${order.customer.name}` : ''}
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
                key={order.updatedAt}
                orderId={order.id}
                isAdmin={isAdmin}
                onSave={saveOrder}
                onDelete={removeOrder}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

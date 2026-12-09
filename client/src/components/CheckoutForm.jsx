import { useState } from 'react';
import { Link } from 'react-router-dom';
import { checkoutOrder, getErrorMessage } from '../api';
import { formatPrice } from '../data/catalog';

const ADDRESS_PREFIX_RE = /^(г\.|ул\.)/i;

export default function CheckoutForm({ notify, cartTotal, cartPositions, onCheckout }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastOrderId, setLastOrderId] = useState(null);

  const addressError = address.trim() && !ADDRESS_PREFIX_RE.test(address.trim())
    ? 'Адрес должен начинаться с «г.» или «ул.»'
    : null;
  const canCheckout = cartPositions > 0 && name.trim() && address.trim() && !addressError && !busy;

  const handleSubmit = async e => {
    e.preventDefault();
    if (!canCheckout) return;
    setBusy(true);
    try {
      const order = await checkoutOrder({ name: name.trim(), address: address.trim() });
      notify('success', `Заказ №${order.id} оформлен на ${formatPrice(order.total)}`);
      setLastOrderId(order.id);
      onCheckout();
    } catch (error) {
      notify('error', `Не удалось оформить заказ: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="list-header">
        <h2>Оформление заказа</h2>
      </div>
      <form className="checkout-form" onSubmit={handleSubmit}>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Имя получателя" aria-label="Имя получателя" maxLength={100} />
        <input
          value={address}
          onChange={e => setAddress(e.target.value)}
          placeholder="г. Минск, ул. Независимости, 25"
          aria-label="Адрес доставки"
          aria-invalid={Boolean(addressError)}
          maxLength={255}
        />
        {addressError && <p className="error" role="alert">{addressError}</p>}
        <button type="submit" className="btn btn-primary" disabled={!canCheckout}>
          {busy && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
          {cartPositions > 0 ? `Оформить заказ · ${formatPrice(cartTotal)}` : 'Корзина пуста'}
        </button>
      </form>
      {lastOrderId && (
        <p className="muted">Заказ №{lastOrderId} оформлен. <Link to="/orders">Перейти к заказам</Link></p>
      )}
    </div>
  );
}

import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAX_QUANTITY, categoryLabel, formatPrice } from '../data/catalog';
import { useColors } from '../context/colorsContext';
import { colorHex, photoOf, stockOf } from '../data/colors';
import validateItem from '../utils/validateItem';
import ProductImage from './ProductImage';

function CartItemRow({ item, isEditing, isPending, maxQuantity, onStartEdit, onCancelEdit, onUpdate, onRemove }) {
  useColors();
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(null);

  const max = maxQuantity;
  const locked = isPending || item.isTemp;
  const overStock = !item.isTemp && item.quantity > max;
  const colors = item.colors ?? [];
  const href = `/products/${item.productId}${item.color ? `?color=${encodeURIComponent(item.color)}` : ''}`;

  const startEdit = () => {
    setDraft({ size: item.size, color: item.color || '', quantity: String(item.quantity) });
    setError(null);
    onStartEdit(item.id);
  };

  const handleChange = e => {
    const { name, value } = e.target;
    setDraft(prev => ({ ...prev, [name]: value }));
    setError(null);
  };

  const save = () => {
    const message = validateItem({ ...draft, sizes: item.sizes, stock: null });
    if (message) {
      setError(message);
      return;
    }
    const changes = {};
    if (draft.size !== item.size) changes.size = draft.size;
    if (draft.color !== (item.color || '')) changes.color = draft.color;
    if (Number(draft.quantity) !== item.quantity) changes.quantity = Number(draft.quantity);
    onCancelEdit();
    if (Object.keys(changes).length > 0) onUpdate(item.id, changes);
  };

  const handleKeyDown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      onCancelEdit();
    }
  };

  const thumb = color => (
    <Link to={href} className="cart-thumb" tabIndex={-1} aria-hidden="true">
      <ProductImage src={photoOf(item, color)} category={item.category} title={item.title} color={color} />
    </Link>
  );

  if (isEditing && draft) {
    return (
      <li className="cart-item editing" onKeyDown={handleKeyDown}>
        {thumb(draft.color)}
        <div className="item-main">
          <h3>{item.title}</h3>
          <p className="muted">
            {formatPrice(item.price)} за шт. · свободно ещё {item.stock ?? '—'} · для этой позиции доступно до {max}
          </p>
          <div className="edit-grid">
            {colors.length > 0 && (
              <label className="field">
                <span>Цвет</span>
                <select name="color" value={draft.color} onChange={handleChange}>
                  {colors.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            )}
            <label className="field">
              <span>Размер</span>
              <select name="size" value={draft.size} onChange={handleChange} autoFocus>
                {item.sizes.map(s => {
                  const own = s === item.size && draft.color === (item.color || '') ? item.quantity : 0;
                  const left = stockOf(item, draft.color, s) + own;
                  return <option key={s} value={s} disabled={left < 1}>{left < 1 ? `${s} — нет` : `${s} — до ${left} шт.`}</option>;
                })}
              </select>
            </label>
            <label className="field">
              <span>Кол-во</span>
              <input name="quantity" type="number" min="1" max={MAX_QUANTITY} value={draft.quantity} onChange={handleChange} />
            </label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="item-actions">
            <button type="button" className="btn btn-primary" onClick={save}>Сохранить</button>
            <button type="button" className="btn" onClick={onCancelEdit}>Отмена</button>
          </div>
        </div>
      </li>
    );
  }

  return (
    <li className={`cart-item ${locked ? 'pending' : ''}`} aria-busy={locked}>
      {thumb(item.color)}
      <div className="item-main">
        <span className="badge">{categoryLabel(item.category)}</span>
        <h3>
          <Link to={href} className="plain-link">{item.title}</Link>
          {locked && <span className="spinner spinner-sm" title="Синхронизация с сервером" />}
        </h3>
        <p className="item-props">
          {item.color && (
            <span className="item-color">
              <span className="swatch swatch-static swatch-xs" style={{ '--swatch': colorHex(item.color) }} />
              {item.color}
            </span>
          )}
          <span>Размер {item.size}</span>
          <span className="muted">{formatPrice(item.price)} за шт.</span>
          {item.isTemp && <span className="muted">сохраняется…</span>}
        </p>
        {overStock && (
          <p className="error stock-warning">
            Свободно ещё {item.stock}, для этой позиции доступно {max}: уменьшите количество
          </p>
        )}
        <div className="item-actions">
          <button type="button" className="link" onClick={startEdit} disabled={locked}>Изменить</button>
          <button type="button" className="link link-danger" onClick={() => onRemove(item.id)} disabled={locked}>Удалить</button>
        </div>
      </div>
      <div className="item-side">
        <strong className="item-total">{formatPrice(item.price * item.quantity)}</strong>
        <div className="qty" aria-label="Количество">
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => onUpdate(item.id, { quantity: item.quantity - 1 })}
            disabled={locked || item.quantity <= 1}
            aria-label="Уменьшить"
          >−</button>
          <span>{item.quantity}</span>
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => onUpdate(item.id, { quantity: item.quantity + 1 })}
            disabled={locked || item.quantity >= MAX_QUANTITY}
            aria-label="Увеличить"
          >+</button>
        </div>
      </div>
    </li>
  );
}

export default memo(CartItemRow);

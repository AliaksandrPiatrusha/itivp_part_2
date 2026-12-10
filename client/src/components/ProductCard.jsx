import { memo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useShop } from '../context/shopContext';
import { photoOf, stockOf } from '../data/colors';
import { categoryLabel, formatPrice, formatRating, pluralReviews } from '../data/catalog';
import ColorSwatches from './ColorSwatches';
import Icon from './Icon';
import ProductImage from './ProductImage';

function ProductCard({ product, preferColor }) {
  const shop = useShop();
  const navigate = useNavigate();
  const [color, setColor] = useState(product.colors.includes(preferColor) ? preferColor : product.colors[0] ?? '');
  const [picking, setPicking] = useState(false);

  const href = `/products/${product.id}${color ? `?color=${encodeURIComponent(color)}` : ''}`;
  const isFavorite = Boolean(shop?.favorites.ids.has(product.id));
  const inCart = shop?.cart.inCart[product.id] || 0;
  const inCartColor = shop?.cart.inCart[`${product.id}|${color}`] || 0;
  const free = stockOf(product, color);
  const soldOut = product.colors.filter(c => stockOf(product, c) < 1);

  const requireLogin = message => navigate('/login', { state: { from: href, message } });

  const handleFavorite = () => {
    if (!shop) requireLogin('Войдите, чтобы добавлять товары в избранное');
    else shop.favorites.toggle(product);
  };

  const add = size => {
    setPicking(false);
    shop.cart.addItem(product, size, 1, color);
  };

  const handleCart = () => {
    if (!shop) requireLogin('Войдите, чтобы добавлять товары в корзину');
    else if (product.sizes.length === 1) add(product.sizes[0]);
    else setPicking(true);
  };

  let action;
  if (free < 1 && shop && inCartColor > 0) {
    action = <Link to="/cart" className="btn btn-block-sm">Всё в корзине</Link>;
  } else if (free < 1) {
    action = <button type="button" className="btn btn-block-sm" disabled>{product.stock < 1 ? 'Нет в наличии' : 'Нет в этом цвете'}</button>;
  } else if (picking) {
    action = (
      <div className="size-picker" role="group" aria-label={`Размер для «${product.title}»`}>
        {product.sizes.map(s => {
          const out = stockOf(product, color, s) < 1;
          return (
            <button
              key={s}
              type="button"
              className={`chip ${out ? 'sold-out' : ''}`}
              onClick={() => add(s)}
              disabled={out}
              title={out ? `${s} — нет в наличии` : `${s} — ${stockOf(product, color, s)} шт.`}
            >
              {s}
            </button>
          );
        })}
        <button type="button" className="chip chip-close" onClick={() => setPicking(false)} aria-label="Закрыть">×</button>
      </div>
    );
  } else {
    action = (
      <button type="button" className="btn btn-outline btn-block-sm" onClick={handleCart}>
        <Icon name="cart" size={18} />
        {inCart > 0 ? `В корзину · уже ${inCart}` : 'В корзину'}
      </button>
    );
  }

  return (
    <article className="product-card" aria-label={product.title}>
      <Link to={href} className="product-card-media">
        <ProductImage src={photoOf(product, color)} category={product.category} title={product.title} color={color} />
        {product.stock < 1 && <span className="ribbon">Нет в наличии</span>}
        {product.stock > 0 && free < 1 && <span className="ribbon">Нет в этом цвете</span>}
        {free > 0 && free <= 5 && <span className="ribbon ribbon-warn">Осталось {free}</span>}
      </Link>
      <button
        type="button"
        className={`fav-btn ${isFavorite ? 'active' : ''}`}
        onClick={handleFavorite}
        aria-pressed={isFavorite}
        aria-label={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
      >
        <Icon name="heart" size={20} filled={isFavorite} />
      </button>
      <div className="product-card-body">
        <span className="product-card-category">{categoryLabel(product.category)}</span>
        <Link to={href} className="product-card-title">{product.title}</Link>
        <strong className="product-card-price">{formatPrice(product.price)}</strong>
        <span className="product-card-rating">
          <Icon name="star" size={15} filled className="star-icon" />
          {product.reviewsCount > 0
            ? <>{formatRating(product.rating)} <span className="muted">· {pluralReviews(product.reviewsCount)}</span></>
            : <span className="muted">нет отзывов</span>}
        </span>
        <ColorSwatches colors={product.colors} value={color} onChange={setColor} size="sm" label={`Цвет «${product.title}»`} soldOut={soldOut} />
        <div className="product-card-action">{action}</div>
      </div>
    </article>
  );
}

export default memo(ProductCard);

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { fetchProduct, getErrorMessage, getStatus, isCanceled } from '../api';
import ColorSwatches from '../components/ColorSwatches';
import Icon from '../components/Icon';
import ProductImage from '../components/ProductImage';
import Reviews from '../components/Reviews';
import Stars from '../components/Stars';
import { useShop } from '../context/shopContext';
import { photoOf, stockOf, withStock } from '../data/colors';
import { MAX_QUANTITY, categoryLabel, defaultSize, formatPrice, formatRating, pluralReviews } from '../data/catalog';
import { useSocketEvent } from '../realtime/context';

function ProductView({ product, notify, initialColor }) {
  const shop = useShop();
  const navigate = useNavigate();
  const [color, setColor] = useState(product.colors.includes(initialColor) ? initialColor : product.colors[0] ?? '');
  const [size, setSize] = useState(product.sizes.length === 1 ? product.sizes[0] : '');
  const [quantityDraft, setQuantity] = useState(1);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState({ total: product.reviewsCount, average: product.rating });

  const handleSummary = useCallback(next => setSummary(next), []);

  const isFavorite = Boolean(shop?.favorites.ids.has(product.id));
  const inCart = shop?.cart.inCart[product.id] || 0;
  const inCartVariant = shop?.cart.inCart[size ? `${product.id}|${color}|${size}` : `${product.id}|${color}`] || 0;
  const available = stockOf(product, color, size);
  const soldOut = product.colors.filter(c => stockOf(product, c) < 1);
  const maxQuantity = Math.min(MAX_QUANTITY, available);
  const href = `/products/${product.id}`;

  const quantity = Math.min(quantityDraft, Math.max(1, maxQuantity));

  const requireLogin = message => navigate('/login', { state: { from: href, message } });

  const handleAdd = async () => {
    if (!shop) {
      requireLogin('Войдите, чтобы добавлять товары в корзину');
      return;
    }
    if (product.colors.length > 0 && !color) {
      setError('Выберите цвет');
      return;
    }
    if (!size) {
      setError('Выберите размер');
      return;
    }
    if (quantity < 1 || quantity > maxQuantity) {
      setError(maxQuantity > 0 ? `Можно добавить не больше ${maxQuantity} шт.` : 'Товара больше нет в наличии');
      return;
    }
    setError(null);
    const ok = await shop.cart.addItem(product, size, quantity, color);
    if (ok) setQuantity(1);
  };

  const handleFavorite = () => {
    if (!shop) requireLogin('Войдите, чтобы добавлять товары в избранное');
    else shop.favorites.toggle(product);
  };

  const pickColor = value => {
    setColor(value);
    setError(null);
    navigate({ search: `?color=${encodeURIComponent(value)}` }, { replace: true });
  };

  const variant = [product.colors.length > 0 && color ? `в цвете «${color}»` : '', size ? `размера ${size}` : '']
    .filter(Boolean).join(' ');
  const inVariant = variant ? ` ${variant}` : '';
  let stockText;
  if (product.stock < 1) stockText = <span className="stock stock-out">Нет в наличии</span>;
  else if (available < 1) stockText = <span className="stock stock-out">Нет{inVariant}</span>;
  else if (available <= 5) stockText = <span className="stock stock-low">Осталось {available} шт.{inVariant}</span>;
  else stockText = <span className="stock stock-in">В наличии {available} шт.{inVariant}</span>;

  let addLabel = 'Добавить в корзину';
  if (product.stock < 1) addLabel = 'Нет в наличии';
  else if (available < 1) addLabel = shop && inCartVariant > 0 ? 'Всё уже в корзине' : size ? 'Нет этого размера' : 'Нет в этом цвете';

  return (
    <div className="product-page">
      <nav className="breadcrumbs" aria-label="Навигация по разделам">
        <Link to="/">Каталог</Link>
        <span aria-hidden="true">›</span>
        <Link to={`/?category=${product.category}`}>{categoryLabel(product.category)}</Link>
        <span aria-hidden="true">›</span>
        <span>{product.title}</span>
      </nav>

      <div className="product-layout">
        <div className="gallery">
          {product.colors.length > 1 && (
            <div className="gallery-thumbs" role="radiogroup" aria-label="Фото по цветам">
              {product.colors.map(c => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={`Показать цвет ${c}`}
                  className={`gallery-thumb ${color === c ? 'active' : ''}`}
                  onClick={() => pickColor(c)}
                >
                  <ProductImage src={photoOf(product, c)} category={product.category} title={product.title} color={c} />
                </button>
              ))}
            </div>
          )}
          <div className="gallery-main">
            <ProductImage src={photoOf(product, color)} category={product.category} title={product.title} color={color} />
            {product.imageUrl && color && color !== product.colors[0] && !product.colorImages?.[color] && (
              <p className="photo-note">Фото в цвете «{color}» пока нет, на фото — «{product.colors[0]}»</p>
            )}
          </div>
        </div>

        <div className="product-info">
          <span className="muted">{categoryLabel(product.category)} · арт. {String(product.id).padStart(6, '0')}</span>
          <h2 className="product-title">{product.title}</h2>
          <a href="#reviews" className="rating-link">
            <Stars value={summary.average || 0} />
            <span>{formatRating(summary.average)}</span>
            <span className="muted">{summary.total ? pluralReviews(summary.total) : 'нет отзывов'}</span>
          </a>

          {product.colors.length > 0 && (
            <div className="option-block">
              <span className="option-label">Цвет: <strong>{color || 'не выбран'}</strong></span>
              <ColorSwatches colors={product.colors} value={color} onChange={pickColor} size="lg" soldOut={soldOut} />
            </div>
          )}

          <div className="option-block">
            <span className="option-label">Размер: <strong>{size || 'не выбран'}</strong></span>
            <div className="chips" role="radiogroup" aria-label="Размер">
              {product.sizes.map(s => {
                const left = stockOf(product, color, s);
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={size === s}
                    aria-label={left < 1 ? `${s}, нет в наличии` : `${s}, ${left} шт.`}
                    title={left < 1 ? 'Нет в наличии' : `${left} шт.`}
                    className={`chip chip-lg ${size === s ? 'active' : ''} ${left < 1 ? 'sold-out' : ''}`}
                    onClick={() => { setSize(s); setError(null); }}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            {!size && product.sizes.length > 1 && (
              <button type="button" className="link small" onClick={() => setSize(defaultSize(product.sizes))}>
                Подобрать мой размер (M)
              </button>
            )}
          </div>

          {product.description && (
            <div className="option-block">
              <h3>Описание</h3>
              <p className="description">{product.description}</p>
            </div>
          )}

          <dl className="specs">
            <div><dt>Категория</dt><dd>{categoryLabel(product.category)}</dd></div>
            <div><dt>Размеры</dt><dd>{product.sizes.join(', ')}</dd></div>
            <div><dt>Цвета</dt><dd>{product.colors.length ? product.colors.join(', ') : '—'}</dd></div>
            <div><dt>Артикул</dt><dd>{String(product.id).padStart(6, '0')}</dd></div>
          </dl>
        </div>

        <aside className="buy-box card">
          <strong className="buy-price">{formatPrice(product.price)}</strong>
          {stockText}
          {available > 0 && (
            <div className="qty qty-lg" aria-label="Количество">
              <button type="button" className="btn btn-icon" onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label="Меньше">−</button>
              <span>{quantity}</span>
              <button type="button" className="btn btn-icon" onClick={() => setQuantity(quantity + 1)} disabled={quantity >= maxQuantity} aria-label="Больше">+</button>
            </div>
          )}
          <button type="button" className="btn btn-primary btn-lg" onClick={handleAdd} disabled={available < 1}>
            <Icon name="cart" size={20} />
            {addLabel}
          </button>
          <button type="button" className={`btn btn-lg btn-fav ${isFavorite ? 'active' : ''}`} onClick={handleFavorite} aria-pressed={isFavorite}>
            <Icon name="heart" size={20} filled={isFavorite} />
            {isFavorite ? 'В избранном' : 'В избранное'}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
          {inCart > 0 && (
            <p className="muted">В корзине уже {inCart} шт. · <Link to="/cart">перейти в корзину</Link></p>
          )}
          <ul className="perks">
            <li>Доставка по Беларуси от 1 дня</li>
            <li>Примерка перед оплатой</li>
            <li>Возврат в течение 14 дней</li>
          </ul>
        </aside>
      </div>

      <Reviews productId={product.id} notify={notify} onSummary={handleSummary} />
    </div>
  );
}

export default function ProductPage({ notify }) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const [state, setState] = useState({ id: null, status: 'loading', product: null, error: null, notFound: false });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchProduct(id, controller.signal)
      .then(product => setState({ id, status: 'ready', product, error: null, notFound: false }))
      .catch(error => {
        if (isCanceled(error)) return;
        const status = getStatus(error);
        setState({ id, status: 'error', product: null, error: getErrorMessage(error), notFound: status === 404 || status === 400 });
      });
    return () => controller.abort();
  }, [id, reloadKey]);

  useSocketEvent('products:stock', stocks => {
    if (!stocks.some(s => s.id === state.product?.id)) return;
    const update = withStock(stocks);
    setState(prev => ({ ...prev, product: update(prev.product) }));
  });

  const title = state.product?.title;
  useEffect(() => {
    const previous = document.title;
    if (title) document.title = `${title} — MyBasket`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  if (state.id !== id || state.status === 'loading') {
    return <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка товара…</p>;
  }
  if (state.status === 'error') {
    return (
      <div className="card placeholder-card">
        <h2>{state.notFound ? 'Товар не найден' : 'Не удалось загрузить товар'}</h2>
        <p className="muted">{state.notFound ? 'Возможно, он был удалён из каталога.' : state.error}</p>
        <div className="item-actions center">
          {!state.notFound && <button type="button" className="btn" onClick={() => setReloadKey(k => k + 1)}>Повторить</button>}
          <Link to="/" className="btn btn-primary">В каталог</Link>
        </div>
      </div>
    );
  }

  return <ProductView key={state.product.id} product={state.product} notify={notify} initialColor={searchParams.get('color')} />;
}

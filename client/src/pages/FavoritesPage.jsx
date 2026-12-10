import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import ProductCard from '../components/ProductCard';
import { useShop } from '../context/shopContext';
import { pluralProducts } from '../data/catalog';

export default function FavoritesPage() {
  const { favorites } = useShop();
  const { items, status, loadError, reload } = favorites;

  useEffect(() => {
    const previous = document.title;
    document.title = 'Избранное — MyBasket';
    return () => {
      document.title = previous;
    };
  }, []);

  let content;
  if (status === 'loading') {
    content = <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка избранного…</p>;
  } else if (status === 'error') {
    content = (
      <div className="placeholder placeholder-error" role="alert">
        <span>Не удалось загрузить избранное. {loadError}</span>
        <button type="button" className="btn btn-primary" onClick={reload}>Повторить</button>
      </div>
    );
  } else if (items.length === 0) {
    content = (
      <div className="empty-state">
        <Icon name="heart" size={44} />
        <h3>В избранном пока пусто</h3>
        <p className="muted">Нажимайте на сердечко у товара, чтобы сохранить его здесь</p>
        <Link to="/" className="btn btn-primary">Перейти в каталог</Link>
      </div>
    );
  } else {
    content = (
      <div className="product-grid product-grid-wide">
        {items.map(p => <ProductCard key={p.id} product={p} />)}
      </div>
    );
  }

  return (
    <div className="catalog-page">
      <div className="catalog-head">
        <div>
          <h2 className="page-title">Избранное</h2>
          <span className="muted">{status === 'ready' ? pluralProducts(items.length) : ''}</span>
        </div>
      </div>
      {content}
    </div>
  );
}

import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CartForm from '../components/CartForm';
import { useAuth } from '../context/authContext';
import { formatPrice } from '../data/catalog';
import useCart from '../hooks/useCart';

function CustomerCatalog({ notify }) {
  const { items, inCart, status, addItem } = useCart(notify);

  const summary = useMemo(() => ({
    units: items.reduce((sum, i) => sum + i.quantity, 0),
    total: items.reduce((sum, i) => sum + i.price * i.quantity, 0)
  }), [items]);

  return (
    <div className="layout">
      <section className="main-column">
        <CartForm onAdd={addItem} inCart={inCart} />
      </section>
      <aside className="side-column">
        <div className="card stats">
          <h2>Корзина</h2>
          {status === 'loading' && <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка…</p>}
          {status === 'error' && <p className="error" role="alert">Не удалось загрузить корзину</p>}
          {status === 'ready' && (
            <dl>
              <div><dt>Товаров</dt><dd>{summary.units}</dd></div>
              <div className="total"><dt>Итого</dt><dd>{formatPrice(summary.total)}</dd></div>
            </dl>
          )}
          <Link to="/cart" className="btn btn-primary btn-block">Перейти в корзину</Link>
        </div>
      </aside>
    </div>
  );
}

function GuestCatalog() {
  const navigate = useNavigate();
  const handleAdd = () => navigate('/login', {
    state: { from: '/', message: 'Войдите, чтобы добавлять товары в корзину' }
  });

  return (
    <div className="layout layout-single">
      <CartForm onAdd={handleAdd} />
    </div>
  );
}

export default function CatalogPage({ notify }) {
  const { user } = useAuth();

  useEffect(() => {
    const previous = document.title;
    document.title = 'Каталог — MyBasket';
    return () => {
      document.title = previous;
    };
  }, []);

  return user ? <CustomerCatalog notify={notify} /> : <GuestCatalog />;
}

import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/authContext';
import { useShop } from '../context/shopContext';
import ColorsProvider from '../context/ColorsProvider';
import ShopProvider from '../context/ShopProvider';
import RealtimeProvider from '../realtime/RealtimeProvider';
import Icon from './Icon';
import Toasts from './Toasts';

const navClass = ({ isActive }) => `nav-link ${isActive ? 'active' : ''}`;

function NavItem({ to, icon, label, count, end }) {
  return (
    <NavLink to={to} end={end} className={navClass}>
      <span className="nav-icon">
        <Icon name={icon} />
        {count > 0 && <span className="nav-count">{count > 99 ? '99+' : count}</span>}
      </span>
      <span>{label}</span>
    </NavLink>
  );
}

function Header() {
  const { user, isAdmin, logout } = useAuth();
  const shop = useShop();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="cart" size={20} />
          </span>
          <span className="brand-text">
            <strong>MyBasket</strong>
            <small>магазин одежды</small>
          </span>
        </Link>

        {user ? (
          <nav className="nav" aria-label="Основная навигация">
            <NavItem to="/" end icon="catalog" label="Каталог" />
            <NavItem to="/favorites" icon="heart" label="Избранное" count={shop?.favorites.ids.size} />
            <NavItem to="/orders" icon="orders" label={isAdmin ? 'Все заказы' : 'Заказы'} />
            <NavItem to="/cart" icon="cart" label="Корзина" count={shop?.cart.count} />
            {isAdmin && <NavItem to="/admin/products" icon="admin" label="Товары" />}
            {isAdmin && <NavItem to="/admin/stats" icon="chart" label="Статистика" />}
            <div className="nav-user">
              <span className="nav-icon"><Icon name="user" /></span>
              <span className="nav-user-email" title={user.email}>{isAdmin ? 'Администратор' : user.email}</span>
              <button type="button" className="nav-logout" onClick={handleLogout}>Выйти</button>
            </div>
          </nav>
        ) : (
          <nav className="nav" aria-label="Вход">
            <NavItem to="/login" icon="login" label="Вход" />
            <NavItem to="/register" icon="user" label="Регистрация" />
          </nav>
        )}
      </div>
    </header>
  );
}

function Frame({ notifications, onDismiss }) {
  return (
    <>
      <Header />
      <main className="app">
        <Outlet />
      </main>
      <Toasts notifications={notifications} onDismiss={onDismiss} />
    </>
  );
}

export default function Layout({ notify, notifications, onDismiss }) {
  const { user } = useAuth();

  if (!user) {
    return (
      <ColorsProvider>
        <Frame notifications={notifications} onDismiss={onDismiss} />
      </ColorsProvider>
    );
  }

  return (
    <RealtimeProvider key={user.id} user={user} notify={notify}>
      <ColorsProvider>
        <ShopProvider notify={notify}>
          <Frame notifications={notifications} onDismiss={onDismiss} />
        </ShopProvider>
      </ColorsProvider>
    </RealtimeProvider>
  );
}

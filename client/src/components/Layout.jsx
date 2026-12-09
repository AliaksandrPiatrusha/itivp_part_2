import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/authContext';
import RealtimeProvider from '../realtime/RealtimeProvider';
import Toasts from './Toasts';

const navClass = ({ isActive }) => `btn ${isActive ? 'btn-primary' : ''}`;

export default function Layout({ notify, notifications, onDismiss }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="app">
      <header className="app-header">
        <Link to="/" className="brand">
          <h1>MyBasket</h1>
          <p className="muted">Магазин одежды · корзина и заказы</p>
        </Link>
        {user && (
          <nav className="nav" aria-label="Основная навигация">
            <NavLink to="/" end className={navClass}>Каталог</NavLink>
            <NavLink to="/cart" className={navClass}>Корзина</NavLink>
            <NavLink to="/orders" className={navClass}>{isAdmin ? 'Все заказы' : 'Мои заказы'}</NavLink>
            {isAdmin && <NavLink to="/admin/products" className={navClass}>Товары</NavLink>}
          </nav>
        )}
        <div className="user-box">
          {user ? (
            <>
              <span className="muted">{user.email}{isAdmin ? ' · администратор' : ''}</span>
              <button type="button" className="btn" onClick={handleLogout}>Выйти</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={navClass}>Вход</NavLink>
              <NavLink to="/register" className={navClass}>Регистрация</NavLink>
            </>
          )}
        </div>
      </header>

      <main>
        {user ? (
          <RealtimeProvider key={user.id} user={user} notify={notify}>
            <Outlet />
          </RealtimeProvider>
        ) : (
          <Outlet />
        )}
      </main>

      <Toasts notifications={notifications} onDismiss={onDismiss} />
    </div>
  );
}

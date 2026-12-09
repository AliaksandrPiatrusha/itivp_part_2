import { useState } from 'react';
import CartList from './components/CartList';
import LoginForm from './components/LoginForm';
import ProductsAdmin from './components/ProductsAdmin';
import Toasts from './components/Toasts';
import useAuth from './hooks/useAuth';
import useNotifications from './hooks/useNotifications';
import RealtimeProvider from './realtime/RealtimeProvider';

export default function App() {
  const { user, notice, login, register, logout } = useAuth();
  const { notifications, notify, dismiss } = useNotifications();
  const [view, setView] = useState('shop');
  const isAdmin = user?.role === 'admin';
  const currentView = isAdmin ? view : 'shop';

  return (
    <div className="app">
      <header className={`app-header ${user ? '' : 'app-header-centered'}`}>
        <div>
          <h1>MyBasket</h1>
          <p className="muted">Магазин одежды · корзина и заказы</p>
        </div>
        {isAdmin && (
          <nav className="nav">
            <button type="button" className={`btn ${currentView === 'shop' ? 'btn-primary' : ''}`} onClick={() => setView('shop')}>Магазин</button>
            <button type="button" className={`btn ${currentView === 'products' ? 'btn-primary' : ''}`} onClick={() => setView('products')}>Товары</button>
          </nav>
        )}
        {user && (
          <div className="user-box">
            <span className="muted">{user.email}{isAdmin ? ' · администратор' : ''}</span>
            <button type="button" className="btn" onClick={logout}>Выйти</button>
          </div>
        )}
      </header>

      {user
        ? (
          <RealtimeProvider key={user.id} user={user} notify={notify}>
            {currentView === 'products' ? <ProductsAdmin notify={notify} /> : <CartList notify={notify} />}
          </RealtimeProvider>
        )
        : <LoginForm onLogin={login} onRegister={register} notice={notice} />}

      <Toasts notifications={notifications} onDismiss={dismiss} />
    </div>
  );
}

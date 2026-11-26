import CartList from './components/CartList';
import LoginForm from './components/LoginForm';
import Toasts from './components/Toasts';
import useAuth from './hooks/useAuth';
import useNotifications from './hooks/useNotifications';
import RealtimeProvider from './realtime/RealtimeProvider';

export default function App() {
  const { user, notice, login, register, logout } = useAuth();
  const { notifications, notify, dismiss } = useNotifications();

  return (
    <div className="app">
      <header className={`app-header ${user ? '' : 'app-header-centered'}`}>
        <div>
          <h1>Магазин одежды</h1>
          {user && <p className="muted">Корзина и заказы · REST API + Socket.IO в реальном времени</p>}
        </div>
        {user && (
          <div className="user-box">
            <span className="muted">{user.email}{user.role === 'admin' ? ' · администратор' : ''}</span>
            <button type="button" className="btn" onClick={logout}>Выйти</button>
          </div>
        )}
      </header>

      {user
        ? (
          <RealtimeProvider key={user.id} user={user} notify={notify}>
            <CartList notify={notify} />
          </RealtimeProvider>
        )
        : <LoginForm onLogin={login} onRegister={register} notice={notice} />}

      <Toasts notifications={notifications} onDismiss={dismiss} />
    </div>
  );
}

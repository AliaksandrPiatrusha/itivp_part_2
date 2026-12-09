import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/authContext';

export default function RequireAuth({ role }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname, message: 'Войдите, чтобы открыть эту страницу' }} />;
  }

  if (role && user.role !== role) {
    return (
      <div className="card placeholder-card">
        <h2>Доступ запрещён</h2>
        <p className="muted">Эта страница доступна только администратору.</p>
        <Link to="/">На главную</Link>
      </div>
    );
  }

  return <Outlet />;
}

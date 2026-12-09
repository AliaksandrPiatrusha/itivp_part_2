import { Navigate, useLocation } from 'react-router-dom';
import LoginForm from '../components/LoginForm';
import { useAuth } from '../context/authContext';

export default function LoginPage({ mode = 'login' }) {
  const { user, notice, login, register } = useAuth();
  const location = useLocation();
  const from = location.state?.from || '/';

  if (user) return <Navigate to={from} replace />;

  return (
    <LoginForm
      key={mode}
      mode={mode}
      onSubmit={mode === 'login' ? login : register}
      notice={notice || location.state?.message}
      linkState={location.state}
    />
  );
}

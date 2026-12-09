import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

export default function LoginForm({ mode, onSubmit, notice, linkState }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const isLogin = mode === 'login';

  const handleChange = e => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    setError(null);
  };

  const handleSubmit = async e => {
    e.preventDefault();
    const email = form.email.trim();
    if (!email || !form.password) {
      setError('Введите email и пароль');
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setError('Некорректный email');
      return;
    }
    if (!isLogin && form.password.length < MIN_PASSWORD_LENGTH) {
      setError(`Пароль должен содержать не менее ${MIN_PASSWORD_LENGTH} символов`);
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit(email, form.password);
    } catch (err) {
      setError(getErrorMessage(err));
      setIsSubmitting(false);
    }
  };

  return (
    <form className="card auth-form" onSubmit={handleSubmit} noValidate>
      <h2>{isLogin ? 'Вход' : 'Регистрация'}</h2>
      {notice && <p className="notice">{notice}</p>}
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" value={form.email} onChange={handleChange} autoComplete="email" maxLength={254} autoFocus />
      </label>
      <label className="field">
        <span>Пароль</span>
        <input
          name="password"
          type="password"
          value={form.password}
          onChange={handleChange}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          placeholder={isLogin ? '' : 'не менее 6 символов'}
          maxLength={72}
        />
      </label>
      <p className="error" role="alert">{error}</p>
      <button type="submit" className="btn btn-primary btn-block" disabled={isSubmitting}>
        {isSubmitting && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
        {isSubmitting ? 'Отправка…' : isLogin ? 'Войти' : 'Зарегистрироваться'}
      </button>
      <p className="muted auth-switch">
        {isLogin ? 'Нет аккаунта?' : 'Уже зарегистрированы?'}{' '}
        <Link to={isLogin ? '/register' : '/login'} state={linkState}>
          {isLogin ? 'Зарегистрироваться' : 'Войти'}
        </Link>
      </p>
    </form>
  );
}

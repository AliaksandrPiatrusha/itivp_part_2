import { useCallback, useEffect, useMemo, useState } from 'react';
import { AUTH_EXPIRED_EVENT, TOKEN_KEY, USER_KEY, login as apiLogin, register as apiRegister } from '../api';
import { AuthContext } from './authContext';

const readSession = () => {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const user = JSON.parse(localStorage.getItem(USER_KEY));
    return token && user ? { token, user } : null;
  } catch {
    return null;
  }
};

const clearStorage = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession);
  const [notice, setNotice] = useState(null);

  const login = useCallback(async (email, password) => {
    const { token, user } = await apiLogin(email, password);
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setNotice(null);
    setSession({ token, user });
  }, []);

  const register = useCallback(async (email, password) => {
    await apiRegister(email, password);
    await login(email, password);
  }, [login]);

  const logout = useCallback(() => {
    clearStorage();
    setNotice(null);
    setSession(null);
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      clearStorage();
      setSession(null);
      setNotice('Сессия истекла, войдите снова');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, []);

  const user = session?.user ?? null;

  const value = useMemo(() => ({
    user,
    isAdmin: user?.role === 'admin',
    notice,
    login,
    register,
    logout
  }), [user, notice, login, register, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import useNotifications from './hooks/useNotifications';
import AdminColorsPage from './pages/AdminColorsPage';
import AdminProductsPage from './pages/AdminProductsPage';
import CartPage from './pages/CartPage';
import CatalogPage from './pages/CatalogPage';
import FavoritesPage from './pages/FavoritesPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import OrdersPage from './pages/OrdersPage';
import ProductPage from './pages/ProductPage';

export default function App() {
  const { notifications, notify, dismiss } = useNotifications();

  return (
    <Routes>
      <Route element={<Layout notify={notify} notifications={notifications} onDismiss={dismiss} />}>
        <Route index element={<CatalogPage />} />
        <Route path="products/:id" element={<ProductPage notify={notify} />} />
        <Route path="login" element={<LoginPage mode="login" />} />
        <Route path="register" element={<LoginPage mode="register" />} />

        <Route element={<RequireAuth />}>
          <Route path="cart" element={<CartPage notify={notify} />} />
          <Route path="favorites" element={<FavoritesPage />} />
          <Route path="orders" element={<OrdersPage notify={notify} />} />
        </Route>

        <Route element={<RequireAuth role="admin" />}>
          <Route path="admin/products" element={<AdminProductsPage notify={notify} />} />
          <Route path="admin/colors" element={<AdminColorsPage notify={notify} />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

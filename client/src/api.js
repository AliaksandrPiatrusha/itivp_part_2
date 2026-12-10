import axios from 'axios';


export const TOKEN_KEY = 'clothing-store:token';
export const USER_KEY = 'clothing-store:user';

export const AUTH_EXPIRED_EVENT = 'clothing-store:auth-expired';

const DELAY_MS = Number(import.meta.env.VITE_API_DELAY_MS) || 0;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  timeout: 10000
});

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

api.interceptors.request.use(async config => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (DELAY_MS > 0) await sleep(DELAY_MS);
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    const hadToken = Boolean(error.config?.headers?.Authorization);
    if (error.response?.status === 401 && hadToken) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

const unwrap = response => response.data?.data;


export const login = (email, password) => api.post('/auth/login', { email, password }).then(unwrap);
export const register = (email, password) => api.post('/auth/register', { email, password }).then(unwrap);


const PRODUCT_FILTERS = ['search', 'category', 'color', 'size', 'minPrice', 'maxPrice', 'sort'];

export const fetchProducts = (params = {}, signal) => {
  const query = {};
  for (const key of PRODUCT_FILTERS) {
    const value = params[key];
    if (value !== undefined && value !== null && value !== '' && value !== 'all') query[key] = value;
  }
  if (params.limit) {
    query.limit = params.limit;
    query.offset = params.offset ?? 0;
  }
  return api.get('/products', { params: query, signal }).then(response => {
    const { data, meta } = response.data;
    return { items: data, total: meta?.total ?? data.length, hasMore: Boolean(meta?.hasMore) };
  });
};

export const fetchProduct = (id, signal) => api.get(`/products/${id}`, { signal }).then(unwrap);


export const fetchReviews = (productId, signal) =>
  api.get(`/products/${productId}/reviews`, { signal }).then(response => ({
    items: response.data.data,
    summary: response.data.meta
  }));
export const createReview = (productId, review) => api.post(`/products/${productId}/reviews`, review).then(unwrap);
export const updateReview = (productId, id, review) =>
  api.put(`/products/${productId}/reviews/${id}`, review).then(unwrap);
export const deleteReview = (productId, id) => api.delete(`/products/${productId}/reviews/${id}`);


export const fetchFavorites = signal => api.get('/favorites', { signal }).then(unwrap);
export const addFavorite = productId => api.post('/favorites', { productId }).then(unwrap);
export const removeFavorite = productId => api.delete(`/favorites/${productId}`);

export const createProduct = product => api.post('/products', product).then(unwrap);
export const updateProduct = (id, product) => api.put(`/products/${id}`, product).then(unwrap);
export const deleteProduct = id => api.delete(`/products/${id}`);

export const fetchColors = signal => api.get('/colors', { signal }).then(unwrap);
export const fetchStats = (days, signal) => api.get('/stats', { params: { days }, signal }).then(unwrap);
export const createColor = color => api.post('/colors', color).then(unwrap);
export const updateColor = (id, color) => api.put(`/colors/${id}`, color).then(unwrap);
export const deleteColor = id => api.delete(`/colors/${id}`);

export const UPLOAD_TYPES =['image/jpeg', 'image/png', 'image/webp'];
export const UPLOAD_MAX_SIZE = 5 * 1024 * 1024;

export const uploadImage = file =>
  api.post('/uploads', file, { headers: { 'Content-Type': file.type }, timeout: 60000 }).then(unwrap);


export const fetchCart = signal => api.get('/cart', { signal }).then(unwrap);
export const addCartItem = item => api.post('/cart/items', item).then(unwrap);
export const updateCartItem = (id, changes) => api.put(`/cart/items/${id}`, changes).then(unwrap);
export const deleteCartItem = id => api.delete(`/cart/items/${id}`).then(unwrap);
export const clearCart = () => api.delete('/cart');


export const fetchOrders = signal => api.get('/orders', { signal }).then(unwrap);
export const checkoutOrder = customer => api.post('/orders', { customer }).then(unwrap);
export const changeOrderStatus = (id, status) => api.patch(`/orders/${id}/status`, { status }).then(unwrap);
export const fetchOrder = (id, signal) => api.get(`/orders/${id}`, { signal }).then(unwrap);
export const updateOrder = (id, order) => api.put(`/orders/${id}`, order).then(unwrap);
export const deleteOrder = id => api.delete(`/orders/${id}`);


// baseURL может быть относительным (/api в Docker за nginx) — тогда сокет идёт на тот же домен
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL
  || new URL(api.defaults.baseURL, window.location.origin).origin;


const API_ORIGIN = new URL(api.defaults.baseURL, window.location.origin).origin;

export const mediaUrl = url => (url && url.startsWith('/api/') ? `${API_ORIGIN}${url}` : url);


export const isCanceled = error => axios.isCancel(error);

export const getStatus = error => error?.response?.status;

export function getErrorMessage(error) {
  if (axios.isCancel(error)) return 'Запрос отменён';
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return 'Сервер не ответил вовремя';
  if (!error?.response) {
    return 'Сервер недоступен. Проверьте подключение и что API запущен';
  }
  const { status, data } = error.response;
  if (status >= 500) return `Ошибка сервера (${status}). Попробуйте позже`;
  return data?.error?.message || `Ошибка запроса (${status})`;
}

export default api;

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addFavorite, fetchFavorites, getErrorMessage, getStatus, isCanceled, removeFavorite } from '../api';
import { useSocketEvent } from '../realtime/context';

export default function useFavorites(notify) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const busyRef = useRef(new Set());

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const controller = new AbortController();
    fetchFavorites(controller.signal)
      .then(data => {
        setItems(data);
        setStatus('ready');
      })
      .catch(error => {
        if (isCanceled(error)) return;
        setLoadError(getErrorMessage(error));
        setStatus('error');
      });
    return () => controller.abort();
  }, [reloadKey]);

  useSocketEvent('products:stock', stocks => {
    const byId = new Map(stocks.map(s => [s.id, s.stock]));
    setItems(prev => prev.map(p => (byId.has(p.id) ? { ...p, stock: byId.get(p.id) } : p)));
  });

  const reload = useCallback(() => {
    setStatus('loading');
    setLoadError(null);
    setReloadKey(k => k + 1);
  }, []);

  const ids = useMemo(() => new Set(items.map(p => p.id)), [items]);

  const toggle = useCallback(async product => {
    if (busyRef.current.has(product.id)) return false;
    busyRef.current.add(product.id);
    const wasFavorite = itemsRef.current.some(p => p.id === product.id);
    const snapshot = itemsRef.current;

    setItems(prev => (wasFavorite ? prev.filter(p => p.id !== product.id) : [product, ...prev]));
    try {
      if (wasFavorite) {
        await removeFavorite(product.id);
        notify('info', `«${product.title}» удалён из избранного`);
      } else {
        const saved = await addFavorite(product.id);
        setItems(prev => prev.map(p => (p.id === saved.id ? saved : p)));
        notify('success', `«${product.title}» добавлен в избранное`);
      }
      return true;
    } catch (error) {
      if (wasFavorite && getStatus(error) === 404) return true;
      setItems(snapshot);
      notify('error', `Не удалось изменить избранное: ${getErrorMessage(error)}`);
      return false;
    } finally {
      busyRef.current.delete(product.id);
    }
  }, [notify]);

  return { items, ids, status, loadError, reload, toggle };
}

import { useCallback, useEffect, useState } from 'react';
import { changeOrderStatus, deleteOrder, fetchOrders, getErrorMessage, isCanceled, updateOrder } from '../api';
import { useAuth } from '../context/authContext';
import { useSocketEvent } from '../realtime/context';

const upsert = (list, order) => {
  const rest = list.filter(o => o.id !== order.id);
  return [order, ...rest].sort((a, b) => b.id - a.id);
};

export default function useOrders(notify) {
  const { isAdmin } = useAuth();
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchOrders(controller.signal)
      .then(data => {
        setOrders([...data].sort((a, b) => b.id - a.id));
        setStatus('ready');
      })
      .catch(error => {
        if (isCanceled(error)) return;
        setLoadError(getErrorMessage(error));
        setStatus('error');
      });
    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => {
    setStatus('loading');
    setLoadError(null);
    setReloadKey(k => k + 1);
  }, []);

  useSocketEvent('order:created', order => setOrders(prev => upsert(prev, order)));
  useSocketEvent('order:updated', order => setOrders(prev => upsert(prev, order)));
  useSocketEvent('order:deleted', ({ id }) => setOrders(prev => prev.filter(o => o.id !== id)));

  const setOrderStatus = useCallback(async (id, nextStatus) => {
    try {
      const order = await changeOrderStatus(id, nextStatus);
      setOrders(prev => upsert(prev, order));
    } catch (error) {
      notify('error', `Не удалось изменить статус заказа №${id}: ${getErrorMessage(error)}`);
    }
  }, [notify]);

  const saveOrder = useCallback(async (id, data) => {
    try {
      const order = await updateOrder(id, data);
      setOrders(prev => upsert(prev, order));
      notify('success', `Заказ №${id} сохранён`);
      return order;
    } catch (error) {
      notify('error', `Не удалось сохранить заказ №${id}: ${getErrorMessage(error)}`);
      return null;
    }
  }, [notify]);

  const removeOrder = useCallback(async id => {
    try {
      await deleteOrder(id);
      setOrders(prev => prev.filter(o => o.id !== id));
      notify('success', `Заказ №${id} удалён`);
      return true;
    } catch (error) {
      notify('error', `Не удалось удалить заказ №${id}: ${getErrorMessage(error)}`);
      return false;
    }
  }, [notify]);

  return { orders, status, loadError, reload, isAdmin, setOrderStatus, saveOrder, removeOrder };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { changeOrderStatus, checkoutOrder, deleteOrder, fetchOrders, getErrorMessage, isCanceled, updateOrder } from '../api';
import { formatPrice } from '../data/catalog';
import { useRealtime, useSocketEvent } from '../realtime/context';

export const ORDER_STATUSES = {
  new: 'Новый',
  paid: 'Оплачен',
  shipped: 'Отправлен',
  delivered: 'Доставлен',
  cancelled: 'Отменён'
};

const upsert = (list, order) => {
  const rest = list.filter(o => o.id !== order.id);
  return [order, ...rest].sort((a, b) => b.id - a.id);
};

export default function useOrders(notify) {
  const { user } = useRealtime();
  const isAdmin = user.role === 'admin';
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('loading');
  const [busy, setBusy] = useState(false);
  const ordersRef = useRef(orders);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    const controller = new AbortController();
    fetchOrders(controller.signal)
      .then(data => {
        setOrders([...data].sort((a, b) => b.id - a.id));
        setStatus('ready');
      })
      .catch(error => {
        if (isCanceled(error)) return;
        setStatus('error');
        notify('error', `Не удалось загрузить заказы: ${getErrorMessage(error)}`);
      });
    return () => controller.abort();
  }, [notify]);

  useSocketEvent('order:created', order => {
    setOrders(prev => upsert(prev, order));
    if (isAdmin && order.userId !== user.id) {
      notify('info', `Новый заказ №${order.id} от ${order.customer.name} на ${formatPrice(order.total)}`);
    }
  });

  useSocketEvent('order:updated', order => {
    const previous = ordersRef.current.find(o => o.id === order.id);
    setOrders(prev => upsert(prev, order));
    if (!isAdmin && order.userId === user.id && previous?.status !== order.status) {
      notify('info', `Заказ №${order.id}: статус изменён на «${ORDER_STATUSES[order.status]}»`);
    }
  });

  useSocketEvent('order:deleted', ({ id }) => {
    setOrders(prev => prev.filter(o => o.id !== id));
  });

  const checkout = useCallback(async customer => {
    setBusy(true);
    try {
      const order = await checkoutOrder(customer);
      setOrders(prev => upsert(prev, order));
      notify('success', `Заказ №${order.id} оформлен на ${formatPrice(order.total)}`);
      return true;
    } catch (error) {
      notify('error', `Не удалось оформить заказ: ${getErrorMessage(error)}`);
      return false;
    } finally {
      setBusy(false);
    }
  }, [notify]);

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

  return { orders, status, busy, isAdmin, checkout, setOrderStatus, saveOrder, removeOrder };
}

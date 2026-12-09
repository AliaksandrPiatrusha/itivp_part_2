import { useEffect, useMemo, useState } from 'react';
import { AUTH_EXPIRED_EVENT, TOKEN_KEY } from '../api';
import { ORDER_STATUSES, formatPrice } from '../data/catalog';
import { RealtimeContext } from './context';
import { createSocket } from './socket';

export default function RealtimeProvider({ user, notify, children }) {
  const [socket] = useState(() => createSocket(localStorage.getItem(TOKEN_KEY)));
  const [status, setStatus] = useState('connecting');
  const [online, setOnline] = useState([]);
  const [orderStatuses] = useState(() => new Map());
  const isAdmin = user.role === 'admin';

  useEffect(() => {
    const onConnect = () => setStatus('connected');
    const onDisconnect = reason => setStatus(reason === 'io client disconnect' ? 'offline' : 'reconnecting');
    const onConnectError = error => {
      if (error.message === 'unauthorized') {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
        return;
      }
      setStatus('reconnecting');
    };
    const onReconnect = () => notify('success', 'Соединение с сервером восстановлено');
    const onPresenceList = users => setOnline(users);
    const onJoined = joined => {
      setOnline(prev => (prev.some(u => u.id === joined.id) ? prev : [...prev, joined]));
      if (joined.id !== user.id) notify('info', `${joined.email} подключился`);
    };
    const onLeft = left => {
      setOnline(prev => prev.filter(u => u.id !== left.id));
      if (left.id !== user.id) notify('info', `${left.email} отключился`);
    };
    const onOrderCreated = order => {
      orderStatuses.set(order.id, order.status);
      if (isAdmin && order.userId !== user.id) {
        notify('info', `Новый заказ №${order.id} от ${order.customer.name} на ${formatPrice(order.total)}`);
      }
    };
    const onOrderUpdated = order => {
      const previous = orderStatuses.get(order.id);
      orderStatuses.set(order.id, order.status);
      if (!isAdmin && order.userId === user.id && previous !== order.status) {
        notify('info', `Заказ №${order.id}: статус «${ORDER_STATUSES[order.status]}»`);
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.io.on('reconnect', onReconnect);
    socket.on('presence:list', onPresenceList);
    socket.on('presence:joined', onJoined);
    socket.on('presence:left', onLeft);
    socket.on('order:created', onOrderCreated);
    socket.on('order:updated', onOrderUpdated);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.io.off('reconnect', onReconnect);
      socket.off('presence:list', onPresenceList);
      socket.off('presence:joined', onJoined);
      socket.off('presence:left', onLeft);
      socket.off('order:created', onOrderCreated);
      socket.off('order:updated', onOrderUpdated);
      socket.disconnect();
    };
  }, [socket, user.id, isAdmin, notify, orderStatuses]);

  const value = useMemo(() => ({ socket, status, online, user }), [socket, status, online, user]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRealtime, useSocketEvent } from '../realtime/context';

export const GENERAL_ROOM = 'general';
export const supportRoom = userId => `support:${userId}`;

const ACK_TIMEOUT_MS = 5000;
const TYPING_IDLE_MS = 2500;
const TYPING_EXPIRE_MS = 4000;

let tempId = 0;

const emitWithAck = (socket, event, payload) => new Promise(resolve => {
  socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err, response) => {
    resolve(err ? { error: 'Сервер не подтвердил получение' } : response);
  });
});

export default function useChat() {
  const { socket, status, user } = useRealtime();
  const [room, setRoom] = useState(user.role === 'admin' ? GENERAL_ROOM : supportRoom(user.id));
  const [messages, setMessages] = useState([]);
  const [joined, setJoined] = useState({ room: null, persisted: true, error: null });
  const [typing, setTyping] = useState({});
  const typingTimers = useRef({});
  const typingState = useRef({ active: false, timer: null });

  const isConnected = status === 'connected';

  useEffect(() => {
    if (!isConnected) return undefined;
    let active = true;
    emitWithAck(socket, 'chat:join', { room }).then(response => {
      if (!active) return;
      setMessages(response.messages ?? []);
      setJoined({ room, persisted: response.persisted !== false, error: response.error ?? null });
    });
    return () => {
      active = false;
      if (socket.connected) socket.emit('chat:leave', { room });
      Object.values(typingTimers.current).forEach(clearTimeout);
      typingTimers.current = {};
      setTyping({});
      setJoined({ room: null, persisted: true, error: null });
    };
  }, [socket, room, isConnected]);

  useSocketEvent('chat:message', message => {
    if (message.room !== room) return;
    setMessages(prev => (prev.some(m => m.id === message.id) ? prev : [...prev, message]));
  });

  useSocketEvent('chat:system', event => {
    if (event.room !== room) return;
    tempId += 1;
    setMessages(prev => [...prev, { id: `system-${tempId}`, system: true, text: event.text, createdAt: event.createdAt }]);
  });

  useSocketEvent('chat:typing', event => {
    if (event.room !== room) return;
    const { email } = event.user;
    clearTimeout(typingTimers.current[email]);
    if (event.isTyping) {
      typingTimers.current[email] = setTimeout(() => {
        setTyping(prev => {
          const next = { ...prev };
          delete next[email];
          return next;
        });
      }, TYPING_EXPIRE_MS);
      setTyping(prev => ({ ...prev, [email]: true }));
    } else {
      setTyping(prev => {
        const next = { ...prev };
        delete next[email];
        return next;
      });
    }
  });

  const stopTyping = useCallback(() => {
    clearTimeout(typingState.current.timer);
    if (typingState.current.active) {
      socket.emit('chat:typing', { room, isTyping: false });
      typingState.current.active = false;
    }
  }, [socket, room]);

  const notifyTyping = useCallback(() => {
    if (!isConnected) return;
    if (!typingState.current.active) {
      socket.emit('chat:typing', { room, isTyping: true });
      typingState.current.active = true;
    }
    clearTimeout(typingState.current.timer);
    typingState.current.timer = setTimeout(stopTyping, TYPING_IDLE_MS);
  }, [socket, room, isConnected, stopTyping]);

  useEffect(() => stopTyping, [stopTyping]);

  const send = useCallback(async text => {
    stopTyping();
    tempId += 1;
    const pendingId = `pending-${tempId}`;
    const author = { userId: user.id, email: user.email, role: user.role };
    setMessages(prev => [...prev, { id: pendingId, room, author, text, createdAt: new Date().toISOString(), pending: true }]);

    const response = await emitWithAck(socket, 'chat:message', { room, text });
    setMessages(prev => {
      const withoutPending = prev.filter(m => m.id !== pendingId);
      if (response.error) return withoutPending;
      return withoutPending.some(m => m.id === response.message.id)
        ? withoutPending
        : [...withoutPending, response.message];
    });
    return response;
  }, [socket, room, user, stopTyping]);

  const typingUsers = Object.keys(typing);

  return {
    room,
    setRoom,
    messages,
    isJoined: joined.room === room,
    persisted: joined.persisted,
    joinError: joined.error,
    typingUsers,
    send,
    notifyTyping
  };
}

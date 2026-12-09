import { createContext, useContext, useEffect, useRef } from 'react';

export const RealtimeContext = createContext(null);

export const useRealtime = () => {
  const value = useContext(RealtimeContext);
  if (!value) throw new Error('useRealtime должен вызываться внутри RealtimeProvider');
  return value;
};

export const useSocketEvent = (event, handler) => {
  const socket = useContext(RealtimeContext)?.socket;
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!socket) return undefined;
    const listener = (...args) => handlerRef.current(...args);
    socket.on(event, listener);
    return () => socket.off(event, listener);
  }, [socket, event]);
};

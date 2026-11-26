import { createContext, useContext, useEffect, useRef } from 'react';

export const RealtimeContext = createContext(null);

export const useRealtime = () => {
  const value = useContext(RealtimeContext);
  if (!value) throw new Error('useRealtime должен вызываться внутри RealtimeProvider');
  return value;
};

export const useSocketEvent = (event, handler) => {
  const { socket } = useRealtime();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    const listener = (...args) => handlerRef.current(...args);
    socket.on(event, listener);
    return () => socket.off(event, listener);
  }, [socket, event]);
};

import { io } from 'socket.io-client';
import { SOCKET_URL } from '../api';

export const createSocket = token => io(SOCKET_URL, {
  auth: { token },
  autoConnect: false,
  reconnectionDelayMax: 5000
});

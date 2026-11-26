const { randomUUID } = require('crypto');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const Message = require('../mongo/models/Message');
const { isConnected } = require('../mongo/connection');
const allowedOrigins = require('../utils/corsOrigins');
const notifier = require('./notifier');

const GENERAL_ROOM = 'general';
const HISTORY_LIMIT = 50;
const RATE_LIMIT = { messages: 5, windowMs: 5000 };
const SUPPORT_ROOM_RE = /^support:(\d+)$/;

const supportRoom = userId => `support:${userId}`;
const isChatRoom = room => room === GENERAL_ROOM || SUPPORT_ROOM_RE.test(room);
const noop = () => {};

const canAccess = (user, room) => {
  if (room === GENERAL_ROOM) return true;
  const match = SUPPORT_ROOM_RE.exec(typeof room === 'string' ? room : '');
  if (!match) return false;
  return user.role === 'admin' || Number(match[1]) === user.id;
};

const toDTO = message => ({
  id: String(message._id),
  room: message.room,
  author: message.author,
  text: message.text,
  createdAt: message.createdAt
});

const authenticate = (socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (!token) return next(new Error('unauthorized'));
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    socket.data.user = { id: payload.id, email: payload.email, role: payload.role };
    next();
  } catch {
    next(new Error('unauthorized'));
  }
};

const createPresence = () => {
  const online = new Map();
  return {
    add(user) {
      const entry = online.get(user.id) || { user, sockets: 0 };
      entry.sockets += 1;
      online.set(user.id, entry);
      return entry.sockets === 1;
    },
    remove(user) {
      const entry = online.get(user.id);
      if (!entry) return false;
      entry.sockets -= 1;
      if (entry.sockets > 0) return false;
      online.delete(user.id);
      return true;
    },
    has: userId => online.has(userId),
    list: () => [...online.values()].map(e => e.user)
  };
};

const createRateLimiter = () => {
  let stamps = [];
  return () => {
    const now = Date.now();
    stamps = stamps.filter(t => now - t < RATE_LIMIT.windowMs);
    if (stamps.length >= RATE_LIMIT.messages) return false;
    stamps.push(now);
    return true;
  };
};

const loadHistory = async room => {
  if (!isConnected()) return { messages: [], persisted: false };
  const rows = await Message.history(room, HISTORY_LIMIT);
  return { messages: rows.map(toDTO), persisted: true };
};

const saveMessage = async (room, author, text) => {
  if (!isConnected()) {
    return { id: randomUUID(), room, author, text, createdAt: new Date() };
  }
  return toDTO(await Message.create({ room, author, text }));
};

const loadDialogs = async presence => {
  const rows = isConnected() ? await Message.supportDialogs() : [];
  const dialogs = rows.map(r => {
    const userId = Number(SUPPORT_ROOM_RE.exec(r._id)[1]);
    return {
      room: r._id, userId, email: r.email, lastText: r.lastText, lastAt: r.lastAt,
      messages: r.messages, online: presence.has(userId)
    };
  });
  for (const user of presence.list()) {
    if (user.role === 'user' && !dialogs.some(d => d.userId === user.id)) {
      dialogs.push({
        room: supportRoom(user.id), userId: user.id, email: user.email, lastText: null, lastAt: null,
        messages: 0, online: true
      });
    }
  }
  return dialogs.sort((a, b) => Number(b.online) - Number(a.online));
};

const validateText = text => {
  if (typeof text !== 'string' || text.trim() === '') return 'Сообщение не может быть пустым';
  if (text.length > Message.MAX_TEXT_LENGTH) return `Сообщение длиннее ${Message.MAX_TEXT_LENGTH} символов`;
  return null;
};

const safe = handler => async (payload, ack) => {
  const reply = typeof ack === 'function' ? ack : noop;
  try {
    await handler(payload || {}, reply);
  } catch (err) {
    console.error('Socket handler error:', err);
    reply({ error: 'Внутренняя ошибка сервера' });
  }
};

const registerHandlers = (io, presence) => {
  io.on('connection', socket => {
    const { user } = socket.data;
    const allowMessage = createRateLimiter();
    console.log(`Socket connected: ${socket.id} (${user.email}, ${user.role})`);

    socket.join(notifier.userRoom(user.id));
    if (user.role === 'admin') socket.join(notifier.ADMINS_ROOM);

    if (presence.add(user)) socket.broadcast.emit('presence:joined', user);
    socket.emit('presence:list', presence.list());

    socket.on('chat:join', safe(async ({ room }, ack) => {
      if (!canAccess(user, room)) return ack({ error: 'Нет доступа к этой комнате' });
      socket.join(room);
      socket.to(room).emit('chat:system', { room, text: `${user.email} вошёл в чат`, createdAt: new Date() });
      ack({ room, ...(await loadHistory(room)) });
    }));

    socket.on('chat:leave', safe(async ({ room }, ack) => {
      if (!socket.rooms.has(room) || !isChatRoom(room)) return ack({ error: 'Вы не в этой комнате' });
      socket.leave(room);
      socket.to(room).emit('chat:typing', { room, user, isTyping: false });
      socket.to(room).emit('chat:system', { room, text: `${user.email} покинул чат`, createdAt: new Date() });
      ack({ ok: true });
    }));

    socket.on('chat:message', safe(async ({ room, text }, ack) => {
      if (!isChatRoom(room) || !socket.rooms.has(room)) return ack({ error: 'Сначала войдите в комнату' });
      const invalid = validateText(text);
      if (invalid) return ack({ error: invalid });
      if (!allowMessage()) return ack({ error: 'Слишком много сообщений, подождите несколько секунд' });

      const author = { userId: user.id, email: user.email, role: user.role };
      const message = await saveMessage(room, author, text.trim());
      io.to(room).emit('chat:message', message);
      ack({ ok: true, message });

      const match = SUPPORT_ROOM_RE.exec(room);
      if (!match) return;
      const preview = { room, author, text: message.text, createdAt: message.createdAt };
      if (user.role === 'admin') {
        io.to(notifier.userRoom(Number(match[1]))).except(room).emit('support:reply', preview);
      } else {
        io.to(notifier.ADMINS_ROOM).except(room).emit('support:activity', preview);
      }
    }));

    socket.on('chat:typing', ({ room, isTyping } = {}) => {
      if (!isChatRoom(room) || !socket.rooms.has(room)) return;
      socket.to(room).emit('chat:typing', { room, user, isTyping: Boolean(isTyping) });
    });

    socket.on('support:dialogs', safe(async (payload, ack) => {
      if (user.role !== 'admin') return ack({ error: 'Доступно только администраторам' });
      ack({ dialogs: await loadDialogs(presence) });
    }));

    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (isChatRoom(room)) socket.to(room).emit('chat:typing', { room, user, isTyping: false });
      }
    });

    socket.on('disconnect', reason => {
      console.log(`Socket disconnected: ${socket.id} (${user.email}): ${reason}`);
      if (presence.remove(user)) socket.broadcast.emit('presence:left', user);
    });
  });
};

const createSocketServer = httpServer => {
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'] },
    maxHttpBufferSize: 1e5
  });
  io.use(authenticate);
  registerHandlers(io, createPresence());
  notifier.attach(io);
  return io;
};

module.exports = { createSocketServer, GENERAL_ROOM };

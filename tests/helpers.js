const http = require('http');
const os = require('os');
const bcrypt = require('bcrypt');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');
const app = require('../src/app');
const { sequelize, User, Product } = require('../src/db/models');
const { mongoose } = require('../src/mongo/connection');
const { createSocketServer } = require('../src/realtime/socket');

const api = () => request(app);

const resetDb = () => sequelize.query(
  'TRUNCATE "Reviews", "Favorites", "OrderItems", "Orders", "CartItems", "Products", "Users", "Colors" RESTART IDENTITY CASCADE'
);

const createUser = async ({ email, password = 'secret12', role = 'user' }) => {
  const passwordHash = await bcrypt.hash(password, 4);
  return User.create({ email, passwordHash, role });
};

const login = async (email, password = 'secret12') => {
  const res = await api().post('/api/auth/login').send({ email, password });
  return res.body.data.token;
};

const setupUsers = async () => {
  const admin = await createUser({ email: 'admin@test.local', role: 'admin' });
  const user = await createUser({ email: 'user@test.local' });
  const other = await createUser({ email: 'other@test.local' });
  return {
    admin,
    user,
    other,
    adminToken: await login('admin@test.local'),
    userToken: await login('user@test.local'),
    otherToken: await login('other@test.local')
  };
};

const eachVariant = (colors, sizes, count) =>
  Object.fromEntries((colors.length ? colors : ['']).map(c => [c, Object.fromEntries(sizes.map(s => [s, count]))]));

const createProduct = ({ stock = 10, ...overrides } = {}) => {
  const data = { title: 'Футболка тестовая', category: 'tshirts', sizes: ['S', 'M', 'L'], colors: [], price: 25.5, discountPercent: 0, ...overrides };
  return Product.create({ ...data, variantStock: overrides.variantStock || eachVariant(data.colors, data.sizes, stock) });
};

const bearer = token => ({ Authorization: `Bearer ${token}` });

const connectTestMongo = async () => {
  await mongoose.connect(process.env.TEST_MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    runtimeAdapters: { os }
  });
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map(model => model.createIndexes()));
};

const clearMongo = () => Promise.all(Object.values(mongoose.models).map(model => model.deleteMany({})));

const closeAll = () => Promise.all([sequelize.close(), mongoose.disconnect()]);

const startServer = async () => {
  const server = http.createServer(app);
  const io = createSocketServer(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];

  const connect = (token, listen = () => {}) => new Promise((resolve, reject) => {
    const socket = ioClient(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    listen(socket);
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });

  const stop = async () => {
    sockets.forEach(s => s.disconnect());
    await new Promise(resolve => io.close(resolve));
  };

  return { url, io, connect, stop };
};

const waitFor = (socket, event, predicate = () => true, timeoutMs = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    socket.off(event, handler);
    reject(new Error(`Событие ${event} не получено за ${timeoutMs} мс`));
  }, timeoutMs);
  function handler(payload) {
    if (!predicate(payload)) return;
    clearTimeout(timer);
    socket.off(event, handler);
    resolve(payload);
  }
  socket.on(event, handler);
});

const expectNoEvent = (socket, event, ms = 300) => new Promise((resolve, reject) => {
  const handler = payload => reject(new Error(`Неожиданное событие ${event}: ${JSON.stringify(payload)}`));
  socket.on(event, handler);
  setTimeout(() => {
    socket.off(event, handler);
    resolve();
  }, ms);
});

const emitAck = (socket, event, payload) => socket.timeout(3000).emitWithAck(event, payload);

module.exports = {
  api,
  resetDb,
  createUser,
  login,
  setupUsers,
  createProduct,
  bearer,
  sequelize,
  mongoose,
  connectTestMongo,
  clearMongo,
  closeAll,
  startServer,
  waitFor,
  expectNoEvent,
  emitAck
};

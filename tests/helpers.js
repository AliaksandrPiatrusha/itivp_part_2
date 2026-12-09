const bcrypt = require('bcrypt');
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Product } = require('../src/db/models');

const api = () => request(app);

const resetDb = () => sequelize.query(
  'TRUNCATE "OrderItems", "Orders", "CartItems", "Products", "Users" RESTART IDENTITY CASCADE'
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
  await createUser({ email: 'admin@test.local', role: 'admin' });
  await createUser({ email: 'user@test.local' });
  await createUser({ email: 'other@test.local' });
  return {
    adminToken: await login('admin@test.local'),
    userToken: await login('user@test.local'),
    otherToken: await login('other@test.local')
  };
};

const createProduct = (overrides = {}) => Product.create({
  title: 'Футболка тестовая',
  category: 'tshirts',
  sizes: ['S', 'M', 'L'],
  color: 'белый',
  price: 25.5,
  stock: 10,
  discountPercent: 0,
  ...overrides
});

const bearer = token => ({ Authorization: `Bearer ${token}` });

module.exports = { api, resetDb, createUser, login, setupUsers, createProduct, bearer, sequelize };

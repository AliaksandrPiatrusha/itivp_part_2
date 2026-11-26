const orders = require('../models/orders.model');
const cart = require('../models/cart.model');
const products = require('../models/products.model');
const notifier = require('../realtime/notifier');
const ApiError = require('../utils/ApiError');
const { parseId, requireFields, requireAddress } = require('../utils/validators');

const isAdmin = req => req.user.role === 'admin';

const list = async (req, res) => {
  const { status, customer } = req.query;
  const filter = isAdmin(req) ? { status, customer } : { status, customer, userId: req.user.id };
  res.json({ data: await orders.findAll(filter) });
};

const getOne = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await orders.findById(id);
  if (!order || (!isAdmin(req) && order.userId !== req.user.id)) {
    throw ApiError.notFound(`Заказ с id=${id} не найден`);
  }
  res.json({ data: order });
};

const checkout = async (req, res) => {
  requireFields(req.body, ['customer']);
  const customer = { email: req.user.email, ...req.body.customer };
  requireFields(customer, ['name', 'email', 'address']);
  requireAddress(customer.address);

  const items = await cart.getItems(req.user.id);
  if (items.length === 0) throw ApiError.badRequest('Корзина пуста, заказ не может быть создан');

  const order = await orders.checkout({ userId: req.user.id, customer, items });

  res.status(201).location(`/api/orders/${order.id}`).json({ data: order });

  notifier.toUserAndAdmins(order.userId, 'order:created', order);
  products.findStocks(order.items.map(i => i.productId))
    .then(stocks => notifier.toAll('products:stock', stocks))
    .catch(err => console.error('Не удалось разослать остатки:', err.message));
};

const replace = async (req, res) => {
  const id = parseId(req.params.id);
  requireFields(req.body, ['customer', 'items', 'status']);
  requireFields(req.body.customer, ['name', 'email', 'address']);
  requireAddress(req.body.customer.address);

  const { items, status } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    throw ApiError.badRequest('Поле items должно быть непустым массивом');
  }
  if (!orders.STATUSES.includes(status)) {
    throw ApiError.badRequest(`Недопустимый статус: ${status}`, orders.STATUSES);
  }

  const updated = await orders.replace(id, { customer: req.body.customer, items, status });
  if (!updated) throw ApiError.notFound(`Заказ с id=${id} не найден`);
  res.json({ data: updated });
  notifier.toUserAndAdmins(updated.userId, 'order:updated', updated);
};

const changeStatus = async (req, res) => {
  const id = parseId(req.params.id);
  requireFields(req.body, ['status']);
  if (!orders.STATUSES.includes(req.body.status)) {
    throw ApiError.badRequest(`Недопустимый статус: ${req.body.status}`, orders.STATUSES);
  }
  const updated = await orders.updateStatus(id, req.body.status);
  if (!updated) throw ApiError.notFound(`Заказ с id=${id} не найден`);
  res.json({ data: updated });
  notifier.toUserAndAdmins(updated.userId, 'order:updated', updated);
};

const remove = async (req, res) => {
  const id = parseId(req.params.id);
  const deleted = await orders.remove(id);
  if (!deleted) throw ApiError.notFound(`Заказ с id=${id} не найден`);
  res.status(204).end();
  notifier.toUserAndAdmins(deleted.userId, 'order:deleted', { id });
};

module.exports = { list, getOne, checkout, replace, changeStatus, remove };

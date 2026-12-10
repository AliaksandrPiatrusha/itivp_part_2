const { Op } = require('sequelize');
const { sequelize, Order, OrderItem, Product, CartItem } = require('../db/models');
const ApiError = require('../utils/ApiError');

const STATUSES = Order.STATUSES;

const itemsInclude = {
  model: OrderItem,
  as: 'items',
  include: [{ model: Product, as: 'product', attributes: ['category', 'imageUrl', 'colorImages'] }]
};

const calcTotal = items =>
  Number(items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0).toFixed(2));

const escapeLike = value => String(value).replace(/[%_\\]/g, '\\$&');

const toDTO = order => {
  if (!order) return null;
  const plain = order.get({ plain: true });
  return {
    id: plain.id,
    userId: plain.userId,
    customer: {
      name: plain.customerName,
      email: plain.customerEmail,
      phone: plain.customerPhone,
      address: plain.customerAddress
    },
    items: (plain.items || []).map(i => ({
      id: i.id,
      productId: i.productId,
      title: i.title,
      size: i.size,
      color: i.color,
      category: i.product?.category ?? null,
      imageUrl: i.product?.colorImages?.[i.color] || i.product?.imageUrl || '',
      price: Number(i.price),
      quantity: i.quantity
    })),
    total: Number(plain.total),
    status: plain.status,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt
  };
};

const findAll = async ({ status, customer, userId } = {}) => {
  if (status && !STATUSES.includes(status)) return [];

  const where = {};
  if (userId !== undefined) where.userId = userId;
  if (status) where.status = status;
  if (customer) where.customerName = { [Op.iLike]: `%${escapeLike(customer)}%` };

  const orders = await Order.findAll({ where, include: itemsInclude, order: [['id', 'ASC']] });
  return orders.map(toDTO);
};

const findById = async id => {
  const order = await Order.findByPk(id, { include: itemsInclude });
  return toDTO(order);
};

const checkout = ({ userId, customer, items }) =>
  sequelize.transaction(async transaction => {
    const reserved = await CartItem.findAll({ where: { userId }, transaction, lock: transaction.LOCK.UPDATE });
    for (const item of items) {
      const product = await Product.findByPk(item.productId, { transaction });
      const held = reserved.find(r => r.id === item.id);
      if (!product || !held || held.quantity !== item.quantity) {
        throw ApiError.conflict(`Корзина изменилась, проверьте позицию «${item.title}»`, { productId: item.productId });
      }
    }

    const order = await Order.create({
      userId,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerAddress: customer.address,
      status: 'new',
      total: calcTotal(items)
    }, { transaction });

    await OrderItem.bulkCreate(
      items.map(i => ({
        orderId: order.id,
        productId: i.productId,
        title: i.title,
        size: i.size,
        color: i.color || '',
        price: i.price,
        quantity: i.quantity
      })),
      { transaction }
    );

    await CartItem.destroy({ where: { userId }, transaction });

    await order.reload({ include: itemsInclude, transaction });
    return toDTO(order);
  });

const replace = (id, { customer, items, status }) =>
  sequelize.transaction(async transaction => {
    const order = await Order.findByPk(id, { transaction });
    if (!order) return null;

    await order.update({
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerAddress: customer.address,
      status,
      total: calcTotal(items)
    }, { transaction });

    await OrderItem.destroy({ where: { orderId: id }, transaction });
    await OrderItem.bulkCreate(
      items.map(i => ({
        orderId: id,
        productId: i.productId,
        title: i.title,
        size: i.size,
        color: i.color || '',
        price: i.price,
        quantity: i.quantity
      })),
      { transaction }
    );

    await order.reload({ include: itemsInclude, transaction });
    return toDTO(order);
  });

const updateStatus = async (id, status) => {
  const order = await Order.findByPk(id, { include: itemsInclude });
  if (!order) return null;
  await order.update({ status });
  return toDTO(order);
};

const remove = async id => {
  const order = await Order.findByPk(id);
  if (!order) return null;
  await order.destroy();
  return order;
};

module.exports = { STATUSES, findAll, findById, checkout, replace, updateStatus, remove };

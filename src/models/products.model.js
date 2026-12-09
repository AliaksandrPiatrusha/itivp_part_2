const { Op } = require('sequelize');
const { Product, OrderItem } = require('../db/models');
const ApiError = require('../utils/ApiError');

const escapeLike = value => value.replace(/[\\%_]/g, ch => `\\${ch}`);

const findAll = async ({ category, size, maxPrice, search } = {}, { limit, offset = 0 } = {}) => {
  const where = {};
  if (category) where.category = category;
  const query = typeof search === 'string' ? search.trim() : '';
  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    where[Op.or] = [
      { title: { [Op.iLike]: pattern } },
      { color: { [Op.iLike]: pattern } }
    ];
  }
  if (maxPrice !== undefined) {
    const max = Number(maxPrice);
    if (Number.isFinite(max)) where.price = { [Op.lte]: max };
  }

  const order = [['id', 'ASC']];

  if (!size) {
    const { rows, count } = await Product.findAndCountAll({
      where,
      order,
      offset,
      ...(limit !== undefined && { limit })
    });
    return { rows, total: count };
  }

  const all = (await Product.findAll({ where, order })).filter(p => p.sizes.includes(size));
  const end = limit !== undefined ? offset + limit : undefined;
  return { rows: all.slice(offset, end), total: all.length };
};

const findById = id => Product.findByPk(id);

const findByIdForUpdate = (id, transaction) =>
  Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });

const create = data => Product.create(data);

const replace = async (id, data) => {
  const product = await Product.findByPk(id);
  if (!product) return null;
  return product.update(data);
};

const remove = async id => {
  const product = await Product.findByPk(id);
  if (!product) return null;
  const inOrders = await OrderItem.count({ where: { productId: id } });
  if (inOrders > 0) {
    throw ApiError.conflict('Товар есть в оформленных заказах, удалить его нельзя. Обнулите остаток, чтобы снять товар с продажи');
  }
  await product.destroy();
  return product;
};

const decreaseStock = (id, quantity, transaction) =>
  Product.decrement('stock', { by: quantity, where: { id }, transaction });

const findStocks = async ids => {
  const rows = await Product.findAll({ where: { id: ids }, attributes: ['id', 'stock'] });
  return rows.map(p => ({ id: p.id, stock: p.stock }));
};

module.exports = { findAll, findById, findByIdForUpdate, create, replace, remove, decreaseStock, findStocks };

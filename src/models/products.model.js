const { Op } = require('sequelize');
const { sequelize, Product, OrderItem, CartItem } = require('../db/models');
const ApiError = require('../utils/ApiError');

const escapeLike = value => value.replace(/[\\%_]/g, ch => `\\${ch}`);

const RATING_SQL = '(SELECT ROUND(AVG(r.rating)::numeric, 1) FROM "Reviews" AS r WHERE r."productId" = "Product"."id")';
const REVIEWS_COUNT_SQL = '(SELECT COUNT(*) FROM "Reviews" AS r WHERE r."productId" = "Product"."id")';

const withRating = {
  include: [
    [sequelize.literal(RATING_SQL), 'rating'],
    [sequelize.literal(REVIEWS_COUNT_SQL), 'reviewsCount']
  ]
};

const SORTS = {
  default: [['id', 'ASC']],
  new: [['createdAt', 'DESC'], ['id', 'DESC']],
  price_asc: [['price', 'ASC'], ['id', 'ASC']],
  price_desc: [['price', 'DESC'], ['id', 'ASC']],
  rating: [[sequelize.literal(`${RATING_SQL} DESC NULLS LAST`)], [sequelize.literal(`${REVIEWS_COUNT_SQL} DESC`)], ['id', 'ASC']],
  popular: [[sequelize.literal(`${REVIEWS_COUNT_SQL} DESC`)], [sequelize.literal(`${RATING_SQL} DESC NULLS LAST`)], ['id', 'ASC']]
};

const jsonContains = (column, value) =>
  sequelize.where(sequelize.fn('jsonb_exists', sequelize.cast(sequelize.col(column), 'jsonb'), value), true);

const toDTO = product => {
  if (!product) return null;
  const plain = product.get({ plain: true });
  const rating = plain.rating === undefined || plain.rating === null ? null : Number(plain.rating);
  return { ...plain, rating, reviewsCount: Number(plain.reviewsCount ?? 0) };
};

const buildWhere = ({ category, size, color, minPrice, maxPrice, search }) => {
  const conditions = [];
  if (category) conditions.push({ category });
  if (size) conditions.push(jsonContains('sizes', size));
  if (color) conditions.push(jsonContains('colors', String(color).toLowerCase()));

  const query = typeof search === 'string' ? search.trim() : '';
  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    conditions.push({
      [Op.or]: [
        { title: { [Op.iLike]: pattern } },
        { description: { [Op.iLike]: pattern } },
        sequelize.where(sequelize.cast(sequelize.col('colors'), 'text'), { [Op.iLike]: pattern })
      ]
    });
  }

  const price = {};
  const min = Number(minPrice);
  const max = Number(maxPrice);
  if (minPrice !== undefined && minPrice !== '' && Number.isFinite(min)) price[Op.gte] = min;
  if (maxPrice !== undefined && maxPrice !== '' && Number.isFinite(max)) price[Op.lte] = max;
  if (Object.getOwnPropertySymbols(price).length > 0) conditions.push({ price });

  return conditions.length > 0 ? { [Op.and]: conditions } : {};
};

const findAll = async (filters = {}, { limit, offset = 0, sort = 'default' } = {}) => {
  const where = buildWhere(filters);
  const [rows, total] = await Promise.all([
    Product.findAll({
      where,
      attributes: withRating,
      order: SORTS[sort],
      offset,
      ...(limit !== undefined && { limit })
    }),
    Product.count({ where })
  ]);
  return { rows: rows.map(toDTO), total };
};

const findById = async id => toDTO(await Product.findByPk(id, { attributes: withRating }));

const findByIds = async ids => {
  const rows = await Product.findAll({ where: { id: ids }, attributes: withRating });
  return rows.map(toDTO);
};

const create = async data => findById((await Product.create(data)).id);

const isGone = (item, { colors, sizes }) =>
  !sizes.includes(item.size) || (colors.length > 0 ? !colors.includes(item.color) : item.color !== '');

const replace = async (id, data) => {
  const dropped = await sequelize.transaction(async transaction => {
    const product = await Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!product) return null;
    await product.update(data, { transaction });
    const items = await CartItem.findAll({ where: { productId: id }, transaction });
    const gone = items.filter(item => isGone(item, data));
    if (gone.length > 0) await CartItem.destroy({ where: { id: gone.map(item => item.id) }, transaction });
    return gone.map(item => ({ userId: item.userId, color: item.color, size: item.size, quantity: item.quantity }));
  });
  if (!dropped) return null;
  return { product: await findById(id), dropped };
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

const findStocks = async ids => {
  const rows = await Product.findAll({ where: { id: ids }, attributes: ['id', 'stock', 'variantStock'] });
  return rows.map(p => ({ id: p.id, stock: p.stock, variantStock: p.variantStock || {} }));
};

module.exports = { SORTS, findAll, findById, findByIds, create, replace, remove, findStocks };

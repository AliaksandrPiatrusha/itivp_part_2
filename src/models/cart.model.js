const { Op, UniqueConstraintError } = require('sequelize');
const { sequelize, CartItem, Product } = require('../db/models');
const ApiError = require('../utils/ApiError');
const { freeStock, holdsStock } = require('../utils/stock');

const variantName = (color, size) =>
  [color ? `цвета «${color}»` : '', size ? `размера ${size}` : ''].filter(Boolean).join(' ');

const stockError = (inCart, stock, color = '', size = '') => {
  const what = variantName(color, size);
  if (stock <= 0) return ApiError.conflict(what ? `Товара ${what} нет на складе` : 'Товара нет на складе', { stock, inCart });
  return ApiError.conflict(inCart > 0
    ? `В корзине уже ${inCart} из ${stock} доступных ${what}`.trim()
    : `Доступно только ${stock} шт. ${what}`.trim(), { stock, inCart });
};

const quantityInCart = async (userId, productId, { color, size, excludeId, transaction } = {}) => {
  const where = { userId, productId };
  if (color !== undefined) where.color = color;
  if (size !== undefined) where.size = size;
  if (excludeId !== undefined) where.id = { [Op.ne]: excludeId };
  return (await CartItem.sum('quantity', { where, transaction })) || 0;
};

const changeStock = (product, color, size, delta, transaction) => {
  if (delta === 0 || !holdsStock(product, color, size)) return null;
  const key = color || '';
  const bySize = { ...product.variantStock?.[key], [size]: Math.max(0, freeStock(product, color, size) + delta) };
  return product.update({
    stock: Math.max(0, product.stock + delta),
    variantStock: { ...product.variantStock, [key]: bySize }
  }, { transaction });
};

const toDTO = item => ({
  id: item.id,
  productId: item.productId,
  title: item.product ? item.product.title : item.title,
  category: item.product ? item.product.category : null,
  color: item.color,
  colors: item.product ? item.product.colors : [],
  imageUrl: item.product ? item.product.imageUrl : '',
  colorImages: item.product ? item.product.colorImages || {} : {},
  sizes: item.product ? item.product.sizes : [item.size],
  stock: item.product ? freeStock(item.product, item.color, item.size) : null,
  variantStock: item.product ? item.product.variantStock || {} : {},
  size: item.size,
  price: item.product ? Number(item.product.price) : Number(item.price),
  quantity: item.quantity,
  createdAt: item.createdAt
});

const getItems = async userId => {
  const items = await CartItem.findAll({
    where: { userId },
    include: [{ model: Product, as: 'product' }],
    order: [['id', 'ASC']]
  });
  return items.map(toDTO);
};

const findItem = (userId, id) => CartItem.findOne({ where: { id, userId } });

const findSame = (userId, productId, size, color = '') =>
  CartItem.findOne({ where: { userId, productId, size, color } });

const lockProduct = (id, transaction) => Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });

const ensureFree = async (userId, product, color, size, need, transaction) => {
  const free = freeStock(product, color, size);
  if (need <= free) return;
  const inCart = await quantityInCart(userId, product.id, { color, size, transaction });
  throw stockError(inCart, free + inCart, color, size);
};

const addItem = async ({ userId, productId, title, size, color, price, quantity }, retried = false) => {
  try {
    return await sequelize.transaction(async transaction => {
      const product = await lockProduct(productId, transaction);
      await ensureFree(userId, product, color, size, quantity, transaction);

      const existing = await CartItem.findOne({
        where: { userId, productId, size, color },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      const saved = existing
        ? await existing.increment('quantity', { by: quantity, transaction })
        : await CartItem.create({ userId, productId, title, size, color, price, quantity }, { transaction });
      await changeStock(product, color, size, -quantity, transaction);
      return saved;
    });
  } catch (err) {
    if (err instanceof UniqueConstraintError && !retried) {
      return addItem({ userId, productId, title, size, color, price, quantity }, true);
    }
    throw err;
  }
};

const findItemWithProduct = (userId, id) =>
  CartItem.findOne({ where: { id, userId }, include: [{ model: Product, as: 'product' }] });

const updateItem = (userId, id, changes) =>
  sequelize.transaction(async transaction => {
    const item = await CartItem.findOne({ where: { id, userId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item) return null;
    const product = await lockProduct(item.productId, transaction);
    if (product) {
      const quantity = changes.quantity ?? item.quantity;
      const color = changes.color ?? item.color;
      const size = changes.size ?? item.size;
      if (color === item.color && size === item.size) {
        await ensureFree(userId, product, color, size, quantity - item.quantity, transaction);
        await changeStock(product, color, size, item.quantity - quantity, transaction);
      } else {
        await ensureFree(userId, product, color, size, quantity, transaction);
        await changeStock(product, item.color, item.size, item.quantity, transaction);
        await changeStock(product, color, size, -quantity, transaction);
      }
    }
    return item.update(changes, { transaction });
  });

const release = async (items, transaction) => {
  for (const item of items) {
    const product = await lockProduct(item.productId, transaction);
    if (product) await changeStock(product, item.color, item.size, item.quantity, transaction);
  }
};

const removeItem = (userId, id) =>
  sequelize.transaction(async transaction => {
    const item = await CartItem.findOne({ where: { id, userId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item) return null;
    await release([item], transaction);
    await item.destroy({ transaction });
    return item;
  });

const clear = userId =>
  sequelize.transaction(async transaction => {
    const items = await CartItem.findAll({
      where: { userId },
      order: [['productId', 'ASC']],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    await release(items, transaction);
    await CartItem.destroy({ where: { userId }, transaction });
    return items;
  });

const total = items =>
  Number(items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0).toFixed(2));

module.exports = {
  getItems, findItem, findItemWithProduct, findSame, quantityInCart, stockError,
  addItem, updateItem, removeItem, clear, total
};

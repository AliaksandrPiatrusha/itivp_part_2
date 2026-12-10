const { Op, UniqueConstraintError } = require('sequelize');
const { sequelize, CartItem, Product } = require('../db/models');
const ApiError = require('../utils/ApiError');
const { freeStock } = require('../utils/stock');

const stockError = (inCart, stock, color = '') => {
  const what = color ? `цвета «${color}» ` : '';
  if (stock <= 0) return ApiError.conflict(color ? `Товара цвета «${color}» нет на складе` : 'Товара нет на складе', { stock, inCart });
  return ApiError.conflict(inCart > 0
    ? `В корзине уже ${inCart} из ${stock} доступных ${what}`.trim()
    : `Доступно только ${stock} шт. ${what}`.trim(), { stock, inCart });
};

const quantityInCart = async (userId, productId, { color, excludeId, transaction } = {}) => {
  const where = { userId, productId };
  if (color !== undefined) where.color = color;
  if (excludeId !== undefined) where.id = { [Op.ne]: excludeId };
  return (await CartItem.sum('quantity', { where, transaction })) || 0;
};

const holdsStock = (product, color) => product.colors.length === 0 || product.colors.includes(color);

const changeStock = (product, color, delta, transaction) => {
  if (delta === 0 || !holdsStock(product, color)) return null;
  const values = { stock: Math.max(0, product.stock + delta) };
  if (product.colors.length > 0) {
    values.colorStock = { ...product.colorStock, [color]: Math.max(0, freeStock(product, color) + delta) };
  }
  return product.update(values, { transaction });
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
  stock: item.product ? freeStock(item.product, item.color) : null,
  colorStock: item.product ? item.product.colorStock || {} : {},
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

const ensureFree = async (userId, product, color, need, transaction) => {
  const free = freeStock(product, color);
  if (need <= free) return;
  const inCart = await quantityInCart(userId, product.id, { color, transaction });
  throw stockError(inCart, free + inCart, color);
};

const addItem = async ({ userId, productId, title, size, color, price, quantity }, retried = false) => {
  try {
    return await sequelize.transaction(async transaction => {
      const product = await lockProduct(productId, transaction);
      await ensureFree(userId, product, color, quantity, transaction);

      const existing = await CartItem.findOne({
        where: { userId, productId, size, color },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      const saved = existing
        ? await existing.increment('quantity', { by: quantity, transaction })
        : await CartItem.create({ userId, productId, title, size, color, price, quantity }, { transaction });
      await changeStock(product, color, -quantity, transaction);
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
      if (color === item.color) {
        await ensureFree(userId, product, color, quantity - item.quantity, transaction);
        await changeStock(product, color, item.quantity - quantity, transaction);
      } else {
        await ensureFree(userId, product, color, quantity, transaction);
        await changeStock(product, item.color, item.quantity, transaction);
        await changeStock(product, color, -quantity, transaction);
      }
    }
    return item.update(changes, { transaction });
  });

const release = async (items, transaction) => {
  for (const item of items) {
    const product = await lockProduct(item.productId, transaction);
    if (product) await changeStock(product, item.color, item.quantity, transaction);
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

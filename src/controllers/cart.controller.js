const cart = require('../models/cart.model');
const products = require('../models/products.model');
const ApiError = require('../utils/ApiError');
const { parseId, requireFields, requirePositiveInt, requireString } = require('../utils/validators');

const resolveColor = (product, color) => {
  const colors = product.colors || [];
  if (colors.length === 0) return '';
  if (color === undefined || color === null || color === '') {
    throw ApiError.badRequest('Выберите цвет товара', colors);
  }
  const value = requireString(color, 'color', 30).toLowerCase();
  if (!colors.includes(value)) {
    throw ApiError.badRequest(`Цвет «${value}» недоступен для этого товара`, colors);
  }
  return value;
};

const payload = async (userId, itemId) => {
  const items = await cart.getItems(userId);
  const result = { items, total: cart.total(items) };
  if (itemId !== undefined) result.item = items.find(i => i.id === itemId) || null;
  return result;
};

const view = async (req, res) => {
  res.json({ data: await payload(req.user.id) });
};

const addItem = async (req, res) => {
  requireFields(req.body, ['productId', 'size', 'quantity']);
  const { size, quantity } = req.body;
  const productId = parseId(req.body.productId);
  requireString(size, 'size', 10);
  requirePositiveInt(quantity, 'quantity');

  const product = await products.findById(productId);
  if (!product) throw ApiError.badRequest(`Товар с id=${productId} не существует`);
  if (!product.sizes.includes(size)) {
    throw ApiError.badRequest(`Размер ${size} недоступен для этого товара`, product.sizes);
  }
  const color = resolveColor(product, req.body.color);

  await cart.addItem({
    userId: req.user.id,
    productId: product.id,
    title: product.title,
    size,
    color,
    price: product.price,
    quantity
  });
  const saved = await cart.findSame(req.user.id, product.id, size, color);
  res.status(201).json({ data: await payload(req.user.id, saved.id) });
};

const updateItem = async (req, res) => {
  const id = parseId(req.params.itemId);
  if (!req.body || typeof req.body !== 'object') {
    throw ApiError.badRequest('Тело запроса должно быть JSON-объектом');
  }
  const { quantity, size, color } = req.body;
  if (quantity === undefined && size === undefined && color === undefined) {
    throw ApiError.badRequest('Отсутствуют обязательные поля', ['quantity', 'size', 'color']);
  }

  const item = await cart.findItemWithProduct(req.user.id, id);
  if (!item) throw ApiError.notFound(`Позиция корзины с id=${id} не найдена`);

  const changes = {};
  if (quantity !== undefined) {
    requirePositiveInt(quantity, 'quantity');
    if (item.product && quantity > item.quantity) {
      const others = await cart.quantityInCart(req.user.id, item.productId, { excludeId: id });
      if (others + quantity > item.product.stock) {
        throw cart.stockError(others + item.quantity, item.product.stock);
      }
    }
    changes.quantity = quantity;
  }
  const nextSize = size === undefined ? item.size : size;
  const nextColor = color === undefined || !item.product ? item.color : resolveColor(item.product, color);
  if (nextSize !== item.size && item.product && !item.product.sizes.includes(nextSize)) {
    throw ApiError.badRequest(`Размер ${nextSize} недоступен для этого товара`, item.product.sizes);
  }
  if (nextSize !== item.size || nextColor !== item.color) {
    if (await cart.findSame(req.user.id, item.productId, nextSize, nextColor)) {
      throw ApiError.conflict(`Товар размера ${nextSize}${nextColor ? ` цвета «${nextColor}»` : ''} уже есть в корзине`);
    }
    changes.size = nextSize;
    changes.color = nextColor;
  }

  await cart.updateItem(req.user.id, id, changes);
  res.json({ data: await payload(req.user.id, id) });
};

const removeItem = async (req, res) => {
  const id = parseId(req.params.itemId);
  const deleted = await cart.removeItem(req.user.id, id);
  if (!deleted) throw ApiError.notFound(`Позиция корзины с id=${id} не найдена`);
  res.json({ data: await payload(req.user.id) });
};

const clear = async (req, res) => {
  await cart.clear(req.user.id);
  res.status(204).end();
};

module.exports = { view, addItem, updateItem, removeItem, clear };

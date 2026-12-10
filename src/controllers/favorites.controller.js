const favorites = require('../models/favorites.model');
const products = require('../models/products.model');
const ApiError = require('../utils/ApiError');
const { parseId, requireFields } = require('../utils/validators');

const list = async (req, res) => {
  res.json({ data: await favorites.findProducts(req.user.id) });
};

const add = async (req, res) => {
  requireFields(req.body, ['productId']);
  const productId = parseId(req.body.productId);
  const product = await products.findById(productId);
  if (!product) throw ApiError.notFound(`Товар с id=${productId} не найден`);
  const created = await favorites.add(req.user.id, productId);
  res.status(created ? 201 : 200).json({ data: product });
};

const remove = async (req, res) => {
  const productId = parseId(req.params.productId);
  const deleted = await favorites.remove(req.user.id, productId);
  if (!deleted) throw ApiError.notFound(`Товара с id=${productId} нет в избранном`);
  res.status(204).end();
};

module.exports = { list, add, remove };

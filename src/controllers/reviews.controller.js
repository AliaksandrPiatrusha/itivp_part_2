const reviews = require('../models/reviews.model');
const products = require('../models/products.model');
const ApiError = require('../utils/ApiError');
const { parseId, validateReview } = require('../utils/validators');

const requireProduct = async id => {
  const product = await products.findById(id);
  if (!product) throw ApiError.notFound(`Товар с id=${id} не найден`);
  return product;
};

const requireReview = async (productId, id) => {
  const review = await reviews.findOne(productId, id);
  if (!review) throw ApiError.notFound(`Отзыв с id=${id} не найден`);
  return review;
};

const list = async (req, res) => {
  const productId = parseId(req.params.id);
  await requireProduct(productId);
  const { reviews: items, summary } = await reviews.findByProduct(productId);
  res.json({ data: items, meta: summary });
};

const create = async (req, res) => {
  const productId = parseId(req.params.id);
  const data = validateReview(req.body);
  await requireProduct(productId);
  if (await reviews.findByUser(productId, req.user.id)) {
    throw ApiError.conflict('Вы уже оставили отзыв на этот товар. Его можно изменить');
  }
  const review = await reviews.create({ ...data, productId, userId: req.user.id });
  res.status(201).json({ data: review });
};

const update = async (req, res) => {
  const productId = parseId(req.params.id);
  const id = parseId(req.params.reviewId);
  const data = validateReview(req.body);
  const review = await requireReview(productId, id);
  if (review.userId !== req.user.id) throw ApiError.forbidden('Изменить можно только свой отзыв');
  res.json({ data: await reviews.update(review, data) });
};

const remove = async (req, res) => {
  const productId = parseId(req.params.id);
  const id = parseId(req.params.reviewId);
  const review = await requireReview(productId, id);
  if (review.userId !== req.user.id && req.user.role !== 'admin') {
    throw ApiError.forbidden('Удалить можно только свой отзыв');
  }
  await reviews.remove(review);
  res.status(204).end();
};

module.exports = { list, create, update, remove };

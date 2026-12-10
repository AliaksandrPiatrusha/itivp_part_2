const products = require('../models/products.model');
const colors = require('../models/colors.model');
const { announceColors } = require('./colors.controller');
const notifier = require('../realtime/notifier');
const { announceStock } = require('../realtime/stockUpdates');
const ApiError = require('../utils/ApiError');
const { parseId, validateProduct } = require('../utils/validators');

const MAX_LIMIT = 100;

const parsePagination = ({ limit, offset }) => {
  const page = { offset: 0 };
  if (limit !== undefined) {
    const value = Number(limit);
    if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) {
      throw ApiError.badRequest(`Параметр limit должен быть целым числом от 1 до ${MAX_LIMIT}`);
    }
    page.limit = value;
  }
  if (offset !== undefined) {
    const value = Number(offset);
    if (!Number.isInteger(value) || value < 0) {
      throw ApiError.badRequest('Параметр offset должен быть целым неотрицательным числом');
    }
    page.offset = value;
  }
  return page;
};

const parsePrice = (value, field) => {
  if (value === undefined || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw ApiError.badRequest(`Параметр ${field} должен быть неотрицательным числом`);
  }
  return number;
};

const parseFilters = query => {
  const minPrice = parsePrice(query.minPrice, 'minPrice');
  const maxPrice = parsePrice(query.maxPrice, 'maxPrice');
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw ApiError.badRequest('Параметр minPrice не может быть больше maxPrice');
  }
  const text = value => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined);
  return {
    category: text(query.category),
    size: text(query.size),
    color: text(query.color),
    search: text(query.search),
    minPrice,
    maxPrice
  };
};

const parseSort = sort => {
  if (sort === undefined || sort === '') return 'default';
  if (!Object.hasOwn(products.SORTS, sort)) {
    throw ApiError.badRequest(`Недопустимая сортировка: ${sort}`, Object.keys(products.SORTS));
  }
  return sort;
};

const list = async (req, res) => {
  const page = { ...parsePagination(req.query), sort: parseSort(req.query.sort) };
  const { rows, total } = await products.findAll(parseFilters(req.query), page);
  res.json({
    data: rows,
    meta: {
      total,
      limit: page.limit ?? null,
      offset: page.offset,
      hasMore: page.offset + rows.length < total
    }
  });
};

const getOne = async (req, res) => {
  const id = parseId(req.params.id);
  const product = await products.findById(id);
  if (!product) throw ApiError.notFound(`Товар с id=${id} не найден`);
  res.json({ data: product });
};

const create = async (req, res) => {
  const data = validateProduct(req.body);
  const added = await colors.ensure(data.colors);
  const product = await products.create(data);
  res.status(201).location(`/api/products/${product.id}`).json({ data: product });
  if (added) announceColors();
};

const replace = async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateProduct(req.body);
  const added = await colors.ensure(data.colors);
  const result = await products.replace(id, data);
  if (!result) throw ApiError.notFound(`Товар с id=${id} не найден`);
  const { product: updated, dropped } = result;
  res.json({ data: updated });
  announceStock([updated.id]);
  if (added) announceColors();
  for (const userId of new Set(dropped.map(d => d.userId))) {
    const variants = dropped.filter(d => d.userId === userId).map(d => [d.color, d.size].filter(Boolean).join(', '));
    notifier.toUser(userId, 'cart:changed', {
      productId: updated.id,
      message: `«${updated.title}» (${variants.join('; ')}) больше нет в продаже — позиция удалена из корзины`
    });
  }
};

const remove = async (req, res) => {
  const id = parseId(req.params.id);
  const deleted = await products.remove(id);
  if (!deleted) throw ApiError.notFound(`Товар с id=${id} не найден`);
  res.status(204).end();
};

module.exports = { list, getOne, create, replace, remove };

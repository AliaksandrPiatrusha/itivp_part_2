const products = require('../models/products.model');
const notifier = require('../realtime/notifier');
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

const list = async (req, res) => {
  const page = parsePagination(req.query);
  const { rows, total } = await products.findAll(req.query, page);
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
  const product = await products.create(validateProduct(req.body));
  res.status(201).location(`/api/products/${product.id}`).json({ data: product });
};

const replace = async (req, res) => {
  const id = parseId(req.params.id);
  const updated = await products.replace(id, validateProduct(req.body));
  if (!updated) throw ApiError.notFound(`Товар с id=${id} не найден`);
  res.json({ data: updated });
  notifier.toAll('products:stock', [{ id: updated.id, stock: updated.stock }]);
};

const remove = async (req, res) => {
  const id = parseId(req.params.id);
  const deleted = await products.remove(id);
  if (!deleted) throw ApiError.notFound(`Товар с id=${id} не найден`);
  res.status(204).end();
};

module.exports = { list, getOne, create, replace, remove };

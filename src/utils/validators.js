const ApiError = require('./ApiError');

const parseId = value => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw ApiError.badRequest(`Некорректный идентификатор: ${value}`);
  }
  return id;
};

const requireFields = (source, fields) => {
  if (!source || typeof source !== 'object') {
    throw ApiError.badRequest('Тело запроса должно быть JSON-объектом');
  }
  const missing = fields.filter(f => source[f] === undefined || source[f] === null || source[f] === '');
  if (missing.length > 0) {
    throw ApiError.badRequest('Отсутствуют обязательные поля', missing);
  }
};

const requirePositiveInt = (value, field) => {
  if (!Number.isInteger(value) || value < 1) {
    throw ApiError.badRequest(`Поле ${field} должно быть целым числом больше нуля`);
  }
};

const ADDRESS_PREFIX_RE = /^(г\.|ул\.)/i;

const requireAddress = address => {
  if (typeof address !== 'string' || !ADDRESS_PREFIX_RE.test(address.trim())) {
    throw ApiError.badRequest('Адрес должен начинаться с «г.» или «ул.», например: г. Минск, ул. Независимости, 25');
  }
};

const requireString = (value, field, max) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw ApiError.badRequest(`Поле ${field} должно быть непустой строкой`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw ApiError.badRequest(`Поле ${field} должно быть не длиннее ${max} символов`);
  }
  return trimmed;
};

const optionalString = (value, field, max) => {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw ApiError.badRequest(`Поле ${field} должно быть строкой`);
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw ApiError.badRequest(`Поле ${field} должно быть не длиннее ${max} символов`);
  }
  return trimmed;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

const requireEmail = value => {
  const email = String(value ?? '').trim().toLowerCase();
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
    throw ApiError.badRequest('Некорректный email');
  }
  return email;
};

const MAX_PRICE = 99999999;

const validateProduct = body => {
  requireFields(body, ['title', 'category', 'sizes', 'price']);
  const { sizes, price, stock, discountPercent } = body;

  if (!Array.isArray(sizes) || sizes.length === 0 || sizes.length > 20) {
    throw ApiError.badRequest('Поле sizes должно быть непустым массивом (не более 20 размеров)');
  }
  const normalizedSizes = sizes.map(s => requireString(s, 'sizes[]', 10));
  if (new Set(normalizedSizes).size !== normalizedSizes.length) {
    throw ApiError.badRequest('Размеры в поле sizes не должны повторяться');
  }
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || price > MAX_PRICE) {
    throw ApiError.badRequest('Поле price должно быть положительным числом');
  }
  if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) {
    throw ApiError.badRequest('Поле stock должно быть целым неотрицательным числом');
  }
  if (discountPercent !== undefined &&
    (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100)) {
    throw ApiError.badRequest('Поле discountPercent должно быть целым числом от 0 до 100');
  }

  return {
    title: requireString(body.title, 'title', 120),
    category: requireString(body.category, 'category', 50),
    sizes: normalizedSizes,
    color: optionalString(body.color, 'color', 50),
    price: Math.round(price * 100) / 100,
    stock: stock ?? 0,
    discountPercent: discountPercent ?? 0
  };
};

const validateCustomer = (customer, defaultEmail) => {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    throw ApiError.badRequest('Поле customer должно быть объектом');
  }
  const address = requireString(customer.address, 'customer.address', 255);
  requireAddress(address);
  return {
    name: requireString(customer.name, 'customer.name', 100),
    email: requireEmail(customer.email ?? defaultEmail),
    phone: optionalString(customer.phone, 'customer.phone', 30) || null,
    address
  };
};

const validateOrderItems = items => {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw ApiError.badRequest('Поле items должно быть непустым массивом (не более 100 позиций)');
  }
  return items.map(item => {
    requireFields(item, ['productId', 'title', 'size', 'price', 'quantity']);
    if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0) {
      throw ApiError.badRequest('Поле items[].price должно быть положительным числом');
    }
    requirePositiveInt(item.quantity, 'items[].quantity');
    return {
      productId: parseId(item.productId),
      title: requireString(item.title, 'items[].title', 255),
      size: requireString(item.size, 'items[].size', 10),
      price: item.price,
      quantity: item.quantity
    };
  });
};

const parseObjectId = value => {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) {
    throw ApiError.badRequest(`Некорректный ObjectId: ${value}`);
  }
  return value;
};

const queryString = value => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined);

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  parseId,
  requireFields,
  requirePositiveInt,
  requireAddress,
  requireString,
  optionalString,
  requireEmail,
  validateProduct,
  validateCustomer,
  validateOrderItems,
  parseObjectId,
  queryString,
  escapeRegex
};
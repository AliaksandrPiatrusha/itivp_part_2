const { UniqueConstraintError, ForeignKeyConstraintError, ValidationError, ValidationErrorItem } = require('sequelize');
const mongoose = require('mongoose');
const ApiError = require('../src/utils/ApiError');
const errorHandler = require('../src/middleware/errorHandler');
const isAdmin = require('../src/middleware/isAdmin');
const asyncHandler = require('../src/utils/asyncHandler');
const v = require('../src/utils/validators');

const mockRes = () => {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};

const handle = err => {
  const res = mockRes();
  errorHandler(err, {}, res, () => {});
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
};

const expectApiError = (fn, status = 400) => {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(status);
    return err;
  }
  throw new Error('Ожидалась ошибка ApiError');
};

describe('Валидаторы', () => {
  test('parseId принимает только положительные целые', () => {
    expect(v.parseId('15')).toBe(15);
    ['0', '-1', '1.5', 'abc', ''].forEach(value => expectApiError(() => v.parseId(value)));
  });

  test('requireFields перечисляет отсутствующие поля', () => {
    const err = expectApiError(() => v.requireFields({ a: 1, b: '', c: null }, ['a', 'b', 'c', 'd']));
    expect(err.details).toEqual(['b', 'c', 'd']);
    expectApiError(() => v.requireFields(null, ['a']));
    expect(() => v.requireFields({ a: 0 }, ['a'])).not.toThrow();
  });

  test('requireString обрезает пробелы и ограничивает длину', () => {
    expect(v.requireString('  текст ', 'f', 10)).toBe('текст');
    expectApiError(() => v.requireString('   ', 'f', 10));
    expectApiError(() => v.requireString(5, 'f', 10));
    expectApiError(() => v.requireString('x'.repeat(11), 'f', 10));
  });

  test('optionalString допускает пустые значения', () => {
    expect(v.optionalString(undefined, 'f', 5)).toBe('');
    expect(v.optionalString(null, 'f', 5)).toBe('');
    expect(v.optionalString(' a ', 'f', 5)).toBe('a');
    expectApiError(() => v.optionalString(1, 'f', 5));
    expectApiError(() => v.optionalString('x'.repeat(6), 'f', 5));
  });

  test('requireEmail нормализует и проверяет адрес', () => {
    expect(v.requireEmail('  User@Mail.BY ')).toBe('user@mail.by');
    ['user', 'user@', '@mail.by', 'a b@mail.by', undefined, `${'a'.repeat(250)}@mail.by`]
      .forEach(value => expectApiError(() => v.requireEmail(value)));
  });

  test('requireAddress требует «г.» или «ул.» в начале', () => {
    expect(() => v.requireAddress('г. Минск')).not.toThrow();
    expect(() => v.requireAddress('ул. Ленина, 1')).not.toThrow();
    expectApiError(() => v.requireAddress('Минск'));
    expectApiError(() => v.requireAddress(42));
  });

  test('validateProduct нормализует товар и задаёт значения по умолчанию', () => {
    expect(v.validateProduct({ title: ' Худи ', category: 'hoodies', sizes: [' M '], price: 10.555 })).toEqual({
      title: 'Худи', category: 'hoodies', sizes: ['M'], colors: [], description: '', imageUrl: '', colorImages: {}, price: 10.56, stock: 0, variantStock: { '': { M: 0 } }, discountPercent: 0
    });
    const base = { title: 'Х', category: 'c', sizes: ['M'], price: 1 };
    expect(v.validateProduct({ ...base, imageUrl: ' /products/hoodie-basic.jpg ' }).imageUrl).toBe('/products/hoodie-basic.jpg');
    expect(v.validateProduct({ ...base, imageUrl: 'https://images.pexels.com/photos/1/a.jpeg?w=800' }).imageUrl).toMatch(/^https:/);
    expectApiError(() => v.validateProduct({ ...base, imageUrl: 'javascript:alert(1)' }));
    expectApiError(() => v.validateProduct({ ...base, imageUrl: 'photo.jpg' }));
    expectApiError(() => v.validateProduct({ ...base, imageUrl: '/' + 'a'.repeat(500) }));
    expectApiError(() => v.validateProduct({ ...base, imageUrl: 42 }));
    expect(v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], colors: [' Чёрный ', 'белый'], price: 1 }).colors).toEqual(['чёрный', 'белый']);
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], colors: 'чёрный', price: 1 }));
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], colors: new Array(11).fill('x').map((x, i) => x + i), price: 1 }));
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], colors: ['белый', 'Белый'], price: 1 }));
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], price: 1, description: 'x'.repeat(2001) }));
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: new Array(21).fill('M'), price: 1 }));
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], price: Infinity }));
    expectApiError(() => v.validateProduct({ title: 'Х', category: 'c', sizes: ['M'], price: 1, discountPercent: 5.5 }));
  });

  test('validateProduct ведёт остаток по каждому цвету и размеру', () => {
    const base = { title: 'Х', category: 'c', sizes: ['M', 'L'], colors: ['чёрный', 'белый'], price: 1 };
    expect(v.validateProduct({ ...base, variantStock: { 'Чёрный': { M: 4, L: 1 }, 'белый': { L: 2 } } }))
      .toMatchObject({ stock: 7, variantStock: { 'чёрный': { M: 4, L: 1 }, 'белый': { M: 0, L: 2 } } });
    expect(v.validateProduct({ ...base, stock: 6 }))
      .toMatchObject({ stock: 6, variantStock: { 'чёрный': { M: 2, L: 2 }, 'белый': { M: 1, L: 1 } } });
    expect(v.validateProduct({ ...base, colors: [], variantStock: { '': { L: 3 } } }))
      .toMatchObject({ stock: 3, variantStock: { '': { M: 0, L: 3 } } });
    expectApiError(() => v.validateProduct({ ...base, variantStock: [1, 2] }));
    expectApiError(() => v.validateProduct({ ...base, variantStock: { 'красный': { M: 1 } } }));
    expectApiError(() => v.validateProduct({ ...base, variantStock: { 'белый': { XL: 1 } } }));
    expectApiError(() => v.validateProduct({ ...base, variantStock: { 'белый': 3 } }));
    expectApiError(() => v.validateProduct({ ...base, variantStock: { 'белый': { M: -1 } } }));
    expectApiError(() => v.validateProduct({ ...base, variantStock: { 'белый': { M: 1.5 } } }));
    expectApiError(() => v.validateProduct({ ...base, colors: [], variantStock: { 'белый': { M: 1 } } }));
  });
  test('validateCustomer подставляет email по умолчанию и пустой телефон', () => {
    expect(v.validateCustomer({ name: 'Иван', address: 'г. Минск' }, 'a@b.by'))
      .toEqual({ name: 'Иван', email: 'a@b.by', phone: null, address: 'г. Минск' });
    expectApiError(() => v.validateCustomer(['x']));
    expectApiError(() => v.validateCustomer({ name: 'Иван', address: 'г. Минск', phone: 'x'.repeat(31) }, 'a@b.by'));
  });

  test('validateOrderItems проверяет каждую позицию', () => {
    const item = { productId: '3', title: ' Футболка ', size: 'M', price: 10, quantity: 2 };
    expect(v.validateOrderItems([item])).toEqual([{ productId: 3, title: 'Футболка', size: 'M', color: '', price: 10, quantity: 2 }]);
    expect(v.validateOrderItems([{ ...item, color: 'белый' }])[0].color).toBe('белый');
    expectApiError(() => v.validateOrderItems([]));
    expectApiError(() => v.validateOrderItems(new Array(101).fill(item)));
    expectApiError(() => v.validateOrderItems([{ ...item, price: '10' }]));
    expectApiError(() => v.validateOrderItems([{ ...item, productId: 'x' }]));
  });

  test('validateReview проверяет оценку и текст', () => {
    expect(v.validateReview({ rating: 4, comment: ' Хорошо ' })).toEqual({ rating: 4, comment: 'Хорошо' });
    expect(v.validateReview({ rating: 5 })).toEqual({ rating: 5, comment: '' });
    expectApiError(() => v.validateReview({}));
    expectApiError(() => v.validateReview({ rating: 0 }));
    expectApiError(() => v.validateReview({ rating: 6 }));
    expectApiError(() => v.validateReview({ rating: 4.5 }));
    expectApiError(() => v.validateReview({ rating: 5, comment: 'x'.repeat(1001) }));
  });

  test('parseObjectId, queryString и escapeRegex', () => {
    expect(v.parseObjectId('64b7f0c2a1b2c3d4e5f60718')).toBe('64b7f0c2a1b2c3d4e5f60718');
    expectApiError(() => v.parseObjectId('123'));
    expect(v.queryString('  a ')).toBe('a');
    expect(v.queryString('   ')).toBeUndefined();
    expect(v.queryString(['a'])).toBeUndefined();
    expect(v.escapeRegex('a.b*(c)')).toBe('a\\.b\\*\\(c\\)');
  });
});

describe('Единый обработчик ошибок', () => {
  test('ApiError передаёт статус, сообщение и детали', () => {
    expect(handle(ApiError.conflict('Конфликт', ['x']))).toEqual({
      status: 409, body: { error: { status: 409, message: 'Конфликт', details: ['x'] } }
    });
  });

  test('неизвестная ошибка превращается в 500 без утечки текста', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(handle(new Error('секрет'))).toEqual({
      status: 500, body: { error: { status: 500, message: 'Внутренняя ошибка сервера' } }
    });
    spy.mockRestore();
  });

  test('ошибки Sequelize', () => {
    const item = new ValidationErrorItem('bad email', 'Validation error', 'email', 'x');
    expect(handle(new UniqueConstraintError({ errors: [item] })).status).toBe(409);
    expect(handle(new ForeignKeyConstraintError({ parent: { code: '23503' } })).status).toBe(409);
    expect(handle(new ValidationError('bad', [item]))).toMatchObject({ status: 400, body: { error: { details: ['bad email'] } } });
  });

  test('ошибки Mongoose и MongoDB', () => {
    const validation = new mongoose.Error.ValidationError();
    validation.addError('price', new mongoose.Error.ValidatorError({ message: 'price < 0', path: 'price' }));
    expect(handle(validation)).toMatchObject({ status: 400, body: { error: { details: ['price < 0'] } } });
    expect(handle(new mongoose.Error.CastError('ObjectId', 'zzz', '_id')).status).toBe(400);
    expect(handle(Object.assign(new Error('dup'), { code: 11000, keyValue: { userId: 1 } })))
      .toMatchObject({ status: 409, body: { error: { details: ['userId'] } } });
  });
});

describe('Middleware', () => {
  test('isAdmin без пользователя возвращает 401, для admin пропускает дальше', () => {
    const next = jest.fn();
    isAdmin({}, {}, next);
    expect(next.mock.calls[0][0].status).toBe(401);
    isAdmin({ user: { role: 'admin' } }, {}, next);
    expect(next).toHaveBeenLastCalledWith();
  });

  test('asyncHandler передаёт исключение в next', async () => {
    const next = jest.fn();
    const error = new Error('boom');
    await asyncHandler(async () => { throw error; })({}, {}, next);
    expect(next).toHaveBeenCalledWith(error);
  });
});

describe('Настройка CORS', () => {
  test('CORS_ORIGIN задаёт список разрешённых источников', () => {
    jest.isolateModules(() => {
      process.env.CORS_ORIGIN = 'https://a.netlify.app, https://b.example ,';
      expect(require('../src/utils/corsOrigins')).toEqual(['https://a.netlify.app', 'https://b.example']);
      process.env.CORS_ORIGIN = '';
    });
  });
});

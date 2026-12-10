const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');

let tokens;

const product = {
  title: 'Худи оверсайз',
  category: 'hoodies',
  sizes: ['M', 'L'],
  colors: ['серый', 'чёрный'],
  description: 'Тёплое худи из футера',
  imageUrl: '/products/hoodie-basic.jpg',
  price: 79.9,
  stock: 7,
  discountPercent: 10
};

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
});

afterAll(() => sequelize.close());

describe('Товары: полный CRUD администратором', () => {
  let id;

  test('POST /api/products создаёт товар', async () => {
    const res = await api().post('/api/products').set(bearer(tokens.adminToken)).send(product);
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/products/${res.body.data.id}`);
    expect(res.body.data).toMatchObject(product);
    id = res.body.data.id;
  });

  test('GET /api/products/:id возвращает товар без авторизации', async () => {
    const res = await api().get(`/api/products/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe(product.title);
    expect(res.body.data.imageUrl).toBe('/products/hoodie-basic.jpg');
  });

  test('POST /api/products отклоняет некорректную ссылку на фото', async () => {
    const res = await api().post('/api/products').set(bearer(tokens.adminToken)).send({ ...product, imageUrl: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/imageUrl/);
  });

  test('GET /api/products возвращает список с пагинацией и поиском', async () => {
    await createProduct({ title: 'Джинсы прямые', category: 'jeans' });
    const res = await api().get('/api/products').query({ search: 'худи', limit: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ total: 1, limit: 1, offset: 0, hasMore: false });
  });

  test('PUT /api/products/:id обновляет товар', async () => {
    const res = await api().put(`/api/products/${id}`).set(bearer(tokens.adminToken)).send({ ...product, price: 69.9, stock: 3 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ price: 69.9, stock: 3 });
  });

  test('DELETE /api/products/:id удаляет товар', async () => {
    const res = await api().delete(`/api/products/${id}`).set(bearer(tokens.adminToken));
    expect(res.status).toBe(204);
    const after = await api().get(`/api/products/${id}`);
    expect(after.status).toBe(404);
  });
});

describe('Товары: фильтры каталога', () => {
  beforeAll(async () => {
    await createProduct({ title: 'Кроссовки', category: 'shoes', sizes: ['41', '42'], price: 199 });
    await createProduct({ title: 'Носки', category: 'tshirts', sizes: ['42'], price: 5 });
    await createProduct({ title: 'Кепка', category: 'tshirts', sizes: ['M'], price: 15 });
  });

  test('фильтр по категории', async () => {
    const res = await api().get('/api/products').query({ category: 'shoes' });
    expect(res.body.data.map(p => p.title)).toEqual(['Кроссовки']);
  });

  test('фильтр по размеру с пагинацией', async () => {
    const res = await api().get('/api/products').query({ size: '42', limit: 1, offset: 1 });
    expect(res.body.data.map(p => p.title)).toEqual(['Носки']);
    expect(res.body.meta).toMatchObject({ total: 2, offset: 1, hasMore: false });
    const all = await api().get('/api/products').query({ size: '42' });
    expect(all.body.data).toHaveLength(2);
  });

  test('фильтр по максимальной цене, нечисловое значение — 400', async () => {
    const cheap = await api().get('/api/products').query({ maxPrice: 20 });
    expect(cheap.body.data.map(p => p.title).sort()).toEqual(['Кепка', 'Носки']);
    const invalid = await api().get('/api/products').query({ maxPrice: 'abc' });
    expect(invalid.status).toBe(400);
  });

  test('поиск экранирует спецсимволы LIKE', async () => {
    const res = await api().get('/api/products').query({ search: '%' });
    expect(res.body.data).toHaveLength(0);
  });
});

describe('Товары: валидация', () => {
  test.each([
    ['без обязательных полей', {}],
    ['пустой массив размеров', { ...product, sizes: [] }],
    ['повторяющиеся размеры', { ...product, sizes: ['M', 'M'] }],
    ['цена строкой', { ...product, price: '79.9' }],
    ['отрицательный остаток', { ...product, stock: -1 }],
    ['скидка больше 100', { ...product, discountPercent: 150 }],
    ['название длиннее 120 символов', { ...product, title: 'x'.repeat(121) }]
  ])('POST возвращает 400: %s', async (_, body) => {
    const res = await api().post('/api/products').set(bearer(tokens.adminToken)).send(body);
    expect(res.status).toBe(400);
  });

  test.each([
    [{ offset: -1 }], [{ offset: 'abc' }], [{ limit: 0 }]
  ])('GET с некорректной пагинацией %j возвращает 400', async query => {
    const res = await api().get('/api/products').query(query);
    expect(res.status).toBe(400);
  });

  test('GET с некорректным id возвращает 400', async () => {
    const res = await api().get('/api/products/abc');
    expect(res.status).toBe(400);
  });

  test('GET с limit вне диапазона возвращает 400', async () => {
    const res = await api().get('/api/products').query({ limit: 1000 });
    expect(res.status).toBe(400);
  });
});

describe('Товары: права доступа', () => {
  let existing;

  beforeAll(async () => {
    existing = await createProduct();
  });

  test('без токена создание запрещено (401)', async () => {
    const res = await api().post('/api/products').send(product);
    expect(res.status).toBe(401);
  });

  test.each([
    ['POST', () => api().post('/api/products')],
    ['PUT', () => api().put(`/api/products/${existing.id}`)],
    ['DELETE', () => api().delete(`/api/products/${existing.id}`)]
  ])('обычный пользователь получает 403 на %s', async (_, makeRequest) => {
    const res = await makeRequest().set(bearer(tokens.userToken)).send(product);
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('Доступ разрешён только администраторам');
  });
});

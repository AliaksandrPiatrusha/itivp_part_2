const { api, resetDb, setupUsers, bearer, connectTestMongo, clearMongo, closeAll } = require('./helpers');
const Product = require('../src/mongo/models/Product');
const Cart = require('../src/mongo/models/Cart');

let ctx;

const base = { title: 'Куртка бомбер', category: 'jackets', sizes: ['M', 'L'], color: 'хаки', price: 150, stock: 4, tags: ['осень'] };

beforeAll(async () => {
  await resetDb();
  ctx = await setupUsers();
  await connectTestMongo();
});

afterAll(closeAll);

describe('MongoDB: товары — полный CRUD', () => {
  let id;

  test('POST /api/mongo/products создаёт товар с виртуальными полями', async () => {
    const res = await api().post('/api/mongo/products').set(bearer(ctx.adminToken)).send({ ...base, discountPercent: 20 });
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/mongo/products/${res.body.data.id}`);
    expect(res.body.data).toMatchObject({ title: base.title, finalPrice: 120, rating: null, tags: ['осень'] });
    id = res.body.data.id;
  });

  test('GET /api/mongo/products/:id возвращает товар', async () => {
    const res = await api().get(`/api/mongo/products/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
  });

  test('PUT /api/mongo/products/:id заменяет товар и сохраняет теги, если их не передали', async () => {
    const { tags, ...withoutTags } = base;
    const res = await api().put(`/api/mongo/products/${id}`).set(bearer(ctx.adminToken)).send({ ...withoutTags, price: 140 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ price: 140, tags });
  });

  test('DELETE /api/mongo/products/:id удаляет товар и убирает его из корзин', async () => {
    await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send({ productId: id, size: 'M' });
    const res = await api().delete(`/api/mongo/products/${id}`).set(bearer(ctx.adminToken));
    expect(res.status).toBe(200);
    expect(res.body.meta.cartsUpdated).toBe(1);
    const cart = await Cart.findOne({ userId: ctx.user.id });
    expect(cart.items).toHaveLength(0);
    expect((await api().get(`/api/mongo/products/${id}`)).status).toBe(404);
  });

  test.each([
    ['PUT', () => api().put('/api/mongo/products/64b7f0c2a1b2c3d4e5f60718'), 404],
    ['DELETE', () => api().delete('/api/mongo/products/64b7f0c2a1b2c3d4e5f60718'), 404],
    ['PUT с некорректным id', () => api().put('/api/mongo/products/xyz'), 400]
  ])('%s несуществующего товара → %i', async (_, makeRequest, status) => {
    const res = await makeRequest().set(bearer(ctx.adminToken)).send({ ...base, stock: 1 });
    expect(res.status).toBe(status);
  });
});

describe('MongoDB: товары — фильтры и пагинация', () => {
  beforeAll(async () => {
    await clearMongo();
    await Product.create([
      { title: 'Футболка белая', category: 'tshirts', sizes: ['S', 'M'], color: 'белый', price: 20, stock: 5, tags: ['лето', 'базовое'] },
      { title: 'Футболка чёрная', category: 'tshirts', sizes: ['L'], color: 'чёрный', price: 25, stock: 5, tags: ['базовое'] },
      { title: 'Джинсы', category: 'jeans', sizes: ['M'], color: 'синий', price: 90, stock: 5 },
      { title: 'Кроссовки', category: 'shoes', sizes: ['42'], color: 'белый', price: 200, stock: 5 }
    ]);
  });

  test.each([
    ['category', { category: 'tshirts' }, 2],
    ['size', { size: 'M' }, 2],
    ['tag', { tag: 'лето' }, 1],
    ['search по названию', { search: 'футболка' }, 2],
    ['search по цвету', { search: 'белый' }, 2],
    ['search со спецсимволами', { search: '.*' }, 0],
    ['maxPrice', { maxPrice: 50 }, 2]
  ])('фильтр %s', async (_, query, count) => {
    const res = await api().get('/api/mongo/products').query(query);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(count);
    expect(res.body.meta.total).toBe(count);
  });

  test('limit и offset', async () => {
    const res = await api().get('/api/mongo/products').query({ limit: 3, offset: 1 });
    expect(res.body.data).toHaveLength(3);
    expect(res.body.meta).toMatchObject({ total: 4, limit: 3, offset: 1, hasMore: false });
    const first = await api().get('/api/mongo/products').query({ limit: 2 });
    expect(first.body.meta.hasMore).toBe(true);
  });

  test.each([
    [{ limit: 0 }], [{ limit: 101 }], [{ offset: -1 }], [{ maxPrice: 'дёшево' }]
  ])('некорректный параметр %j → 400', async query => {
    const res = await api().get('/api/mongo/products').query(query);
    expect(res.status).toBe(400);
  });
});

describe('MongoDB: товары — валидация и права', () => {
  test.each([
    ['без обязательных полей', {}],
    ['отрицательный остаток', { ...base, stock: -1 }],
    ['tags не массив', { ...base, tags: 'осень' }],
    ['тег длиннее 30 символов', { ...base, tags: ['x'.repeat(31)] }]
  ])('POST → 400: %s', async (_, body) => {
    const res = await api().post('/api/mongo/products').set(bearer(ctx.adminToken)).send(body);
    expect(res.status).toBe(400);
  });

  test('GET с некорректным id → 400, с несуществующим → 404', async () => {
    expect((await api().get('/api/mongo/products/123')).status).toBe(400);
    expect((await api().get('/api/mongo/products/64b7f0c2a1b2c3d4e5f60718')).status).toBe(404);
  });

  test('без токена → 401, обычный пользователь → 403', async () => {
    expect((await api().post('/api/mongo/products').send(base)).status).toBe(401);
    expect((await api().post('/api/mongo/products').set(bearer(ctx.userToken)).send(base)).status).toBe(403);
    expect((await api().put('/api/mongo/products/64b7f0c2a1b2c3d4e5f60718').set(bearer(ctx.userToken)).send(base)).status).toBe(403);
    expect((await api().delete('/api/mongo/products/64b7f0c2a1b2c3d4e5f60718').set(bearer(ctx.userToken))).status).toBe(403);
  });
});

describe('MongoDB: отзывы', () => {
  let productId;
  let reviewId;

  beforeAll(async () => {
    const product = await Product.create({ ...base, title: 'Товар для отзывов' });
    productId = product.id;
  });

  test('POST отзыва пересчитывает рейтинг', async () => {
    const res = await api().post(`/api/mongo/products/${productId}/reviews`).set(bearer(ctx.userToken)).send({ rating: 5, comment: ' Отлично ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ rating: 5, reviewsCount: 1, review: { author: 'user@test.local', comment: 'Отлично' } });
    reviewId = res.body.data.review._id;

    const second = await api().post(`/api/mongo/products/${productId}/reviews`).set(bearer(ctx.otherToken)).send({ rating: 2 });
    expect(second.body.data).toMatchObject({ rating: 3.5, reviewsCount: 2 });
  });

  test.each([
    [{ rating: 0 }], [{ rating: 6 }], [{ rating: 4.5 }], [{}], [{ rating: 5, comment: 'x'.repeat(1001) }]
  ])('некорректный отзыв %j → 400', async body => {
    const res = await api().post(`/api/mongo/products/${productId}/reviews`).set(bearer(ctx.userToken)).send(body);
    expect(res.status).toBe(400);
  });

  test('отзыв на несуществующий товар → 404, без токена → 401', async () => {
    expect((await api().post('/api/mongo/products/64b7f0c2a1b2c3d4e5f60718/reviews').set(bearer(ctx.userToken)).send({ rating: 5 })).status).toBe(404);
    expect((await api().post(`/api/mongo/products/${productId}/reviews`).send({ rating: 5 })).status).toBe(401);
  });

  test('чужой отзыв пользователь удалить не может (404)', async () => {
    const res = await api().delete(`/api/mongo/products/${productId}/reviews/${reviewId}`).set(bearer(ctx.otherToken));
    expect(res.status).toBe(404);
  });

  test('автор удаляет свой отзыв', async () => {
    const res = await api().delete(`/api/mongo/products/${productId}/reviews/${reviewId}`).set(bearer(ctx.userToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ rating: 2, reviewsCount: 1 });
  });

  test('администратор удаляет любой отзыв, после чего рейтинг пуст', async () => {
    const product = await Product.findById(productId);
    const res = await api().delete(`/api/mongo/products/${productId}/reviews/${product.reviews[0].id}`).set(bearer(ctx.adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ rating: null, reviewsCount: 0 });
  });
});

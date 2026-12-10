const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');
const { Review } = require('../src/db/models');

let tokens;
const ids = {};

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  const shirt = await createProduct({ title: 'Рубашка Oxford', category: 'tshirts', sizes: ['S', 'M'], colors: ['голубой', 'белый'], price: 60, description: 'Хлопковая рубашка с воротником на пуговицах' });
  const jeans = await createProduct({ title: 'Джинсы Wide', category: 'jeans', sizes: ['M', 'L'], colors: ['синий'], price: 120 });
  const cap = await createProduct({ title: 'Кепка', category: 'tshirts', sizes: ['M'], colors: ['чёрный', 'белый'], price: 15 });
  const socks = await createProduct({ title: 'Носки', category: 'tshirts', sizes: ['42'], colors: [], price: 5 });
  Object.assign(ids, { shirt: shirt.id, jeans: jeans.id, cap: cap.id, socks: socks.id });
  await Review.bulkCreate([
    { userId: tokens.user.id, productId: jeans.id, rating: 5, comment: '' },
    { userId: tokens.other.id, productId: jeans.id, rating: 4, comment: '' },
    { userId: tokens.user.id, productId: cap.id, rating: 3, comment: '' }
  ]);
});

afterAll(() => sequelize.close());

const titles = res => res.body.data.map(p => p.title);

describe('Каталог: рейтинг в ответе', () => {
  test('у товара есть средняя оценка и число отзывов', async () => {
    const res = await api().get(`/api/products/${ids.jeans}`);
    expect(res.body.data).toMatchObject({ rating: 4.5, reviewsCount: 2, colors: ['синий'], description: '' });
    const empty = await api().get(`/api/products/${ids.socks}`);
    expect(empty.body.data).toMatchObject({ rating: null, reviewsCount: 0 });
  });
});

describe('Каталог: фильтры', () => {
  test('по цвету без учёта регистра', async () => {
    const res = await api().get('/api/products').query({ color: 'Белый' });
    expect(titles(res).sort()).toEqual(['Кепка', 'Рубашка Oxford']);
  });

  test('по размеру вместе с пагинацией считает total по фильтру', async () => {
    const res = await api().get('/api/products').query({ size: 'M', limit: 2 });
    expect(res.body.meta).toMatchObject({ total: 3, hasMore: true });
    expect(res.body.data).toHaveLength(2);
  });

  test('по диапазону цены', async () => {
    const res = await api().get('/api/products').query({ minPrice: 10, maxPrice: 60 });
    expect(titles(res).sort()).toEqual(['Кепка', 'Рубашка Oxford']);
  });

  test('поиск по описанию и по цвету', async () => {
    expect(titles(await api().get('/api/products').query({ search: 'пуговицах' }))).toEqual(['Рубашка Oxford']);
    expect(titles(await api().get('/api/products').query({ search: 'синий' }))).toEqual(['Джинсы Wide']);
  });

  test.each([
    [{ minPrice: -1 }], [{ minPrice: 'x' }], [{ minPrice: 100, maxPrice: 10 }], [{ sort: 'cheap' }]
  ])('некорректные параметры %j → 400', async query => {
    const res = await api().get('/api/products').query(query);
    expect(res.status).toBe(400);
  });
});

describe('Каталог: сортировка', () => {
  test('по цене по возрастанию и убыванию', async () => {
    expect(titles(await api().get('/api/products').query({ sort: 'price_asc' }))).toEqual(['Носки', 'Кепка', 'Рубашка Oxford', 'Джинсы Wide']);
    expect(titles(await api().get('/api/products').query({ sort: 'price_desc' }))[0]).toBe('Джинсы Wide');
  });

  test('по рейтингу: товары без отзывов в конце', async () => {
    const res = titles(await api().get('/api/products').query({ sort: 'rating' }));
    expect(res.slice(0, 2)).toEqual(['Джинсы Wide', 'Кепка']);
  });

  test('по популярности (числу отзывов) и новизне', async () => {
    expect(titles(await api().get('/api/products').query({ sort: 'popular' }))[0]).toBe('Джинсы Wide');
    expect(titles(await api().get('/api/products').query({ sort: 'new' }))[0]).toBe('Носки');
  });
});

describe('Товары: цвета в API администратора', () => {
  test('цвета приводятся к нижнему регистру, повторы запрещены', async () => {
    const body = { title: 'Шарф', category: 'tshirts', sizes: ['M'], colors: ['Красный', 'серый'], price: 20 };
    const res = await api().post('/api/products').set(bearer(tokens.adminToken)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ colors: ['красный', 'серый'], rating: null, reviewsCount: 0 });
    const dup = await api().post('/api/products').set(bearer(tokens.adminToken)).send({ ...body, colors: ['серый', 'Серый'] });
    expect(dup.status).toBe(400);
  });
});

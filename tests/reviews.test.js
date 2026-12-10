const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');
const { Review } = require('../src/db/models');

let tokens;
let product;
let reviewId;

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  product = await createProduct({ title: 'Худи Basic' });
});

afterAll(() => sequelize.close());

const url = (suffix = '') => `/api/products/${product.id}/reviews${suffix}`;

describe('Отзывы: CRUDL', () => {
  test('GET без отзывов: пустой список и пустая сводка', async () => {
    const res = await api().get(url());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [], meta: { total: 0, average: null, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } } });
  });

  test('POST без токена — 401', async () => {
    const res = await api().post(url()).send({ rating: 5 });
    expect(res.status).toBe(401);
  });

  test('POST создаёт отзыв, автор — часть email до @', async () => {
    const res = await api().post(url()).set(bearer(tokens.userToken)).send({ rating: 4, comment: ' Тёплое и мягкое ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ productId: product.id, userId: tokens.user.id, author: 'user', rating: 4, comment: 'Тёплое и мягкое' });
    reviewId = res.body.data.id;
  });

  test('повторный отзыв того же пользователя — 409', async () => {
    const res = await api().post(url()).set(bearer(tokens.userToken)).send({ rating: 5 });
    expect(res.status).toBe(409);
  });

  test.each([[{}], [{ rating: 0 }], [{ rating: 6 }], [{ rating: '5' }], [{ rating: 5, comment: 'x'.repeat(1001) }]])(
    'некорректный отзыв %j — 400', async body => {
      const res = await api().post(url()).set(bearer(tokens.otherToken)).send(body);
      expect(res.status).toBe(400);
    });

  test('GET возвращает отзывы новыми сверху и сводку', async () => {
    await api().post(url()).set(bearer(tokens.otherToken)).send({ rating: 2 });
    const res = await api().get(url());
    expect(res.body.data.map(r => r.author)).toEqual(['other', 'user']);
    expect(res.body.meta).toEqual({ total: 2, average: 3, distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 } });
    const card = await api().get(`/api/products/${product.id}`);
    expect(card.body.data).toMatchObject({ rating: 3, reviewsCount: 2 });
  });

  test('PUT: автор меняет свой отзыв', async () => {
    const res = await api().put(url(`/${reviewId}`)).set(bearer(tokens.userToken)).send({ rating: 5, comment: 'Передумал — отличное' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: reviewId, rating: 5, comment: 'Передумал — отличное' });
  });

  test('PUT чужого отзыва — 403 даже для администратора', async () => {
    expect((await api().put(url(`/${reviewId}`)).set(bearer(tokens.otherToken)).send({ rating: 1 })).status).toBe(403);
    expect((await api().put(url(`/${reviewId}`)).set(bearer(tokens.adminToken)).send({ rating: 1 })).status).toBe(403);
  });

  test('DELETE чужого отзыва покупателем — 403', async () => {
    const res = await api().delete(url(`/${reviewId}`)).set(bearer(tokens.otherToken));
    expect(res.status).toBe(403);
  });

  test('DELETE: автор удаляет свой отзыв, администратор — любой', async () => {
    expect((await api().delete(url(`/${reviewId}`)).set(bearer(tokens.userToken))).status).toBe(204);
    const other = (await api().get(url())).body.data[0];
    expect((await api().delete(url(`/${other.id}`)).set(bearer(tokens.adminToken))).status).toBe(204);
    expect((await api().get(url())).body.data).toEqual([]);
  });

  test('несуществующие товар и отзыв — 404', async () => {
    expect((await api().get('/api/products/99999/reviews')).status).toBe(404);
    expect((await api().post('/api/products/99999/reviews').set(bearer(tokens.userToken)).send({ rating: 5 })).status).toBe(404);
    expect((await api().put(url('/99999')).set(bearer(tokens.userToken)).send({ rating: 5 })).status).toBe(404);
    expect((await api().delete(url('/99999')).set(bearer(tokens.userToken))).status).toBe(404);
  });

  test('отзыв к другому товару не найти по чужому адресу', async () => {
    const created = await api().post(url()).set(bearer(tokens.userToken)).send({ rating: 3 });
    const another = await createProduct({ title: 'Другой товар' });
    const res = await api().delete(`/api/products/${another.id}/reviews/${created.body.data.id}`).set(bearer(tokens.adminToken));
    expect(res.status).toBe(404);
  });

  test('удаление товара удаляет его отзывы', async () => {
    const doomed = await createProduct({ title: 'Удаляемый товар' });
    await api().post(`/api/products/${doomed.id}/reviews`).set(bearer(tokens.userToken)).send({ rating: 4 });
    expect((await api().delete(`/api/products/${doomed.id}`).set(bearer(tokens.adminToken))).status).toBe(204);
    expect(await Review.count({ where: { productId: doomed.id } })).toBe(0);
  });
});

const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');

let tokens;
let first;
let second;

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  first = await createProduct({ title: 'Кеды Canvas' });
  second = await createProduct({ title: 'Пуховик Urban' });
});

afterAll(() => sequelize.close());

describe('Избранное', () => {
  test('без токена — 401', async () => {
    expect((await api().get('/api/favorites')).status).toBe(401);
    expect((await api().post('/api/favorites').send({ productId: first.id })).status).toBe(401);
  });

  test('POST добавляет товар (201), повторно — 200 без дубликата', async () => {
    const res = await api().post('/api/favorites').set(bearer(tokens.userToken)).send({ productId: first.id });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ id: first.id, title: 'Кеды Canvas' });
    const again = await api().post('/api/favorites').set(bearer(tokens.userToken)).send({ productId: first.id });
    expect(again.status).toBe(200);
  });

  test('GET возвращает избранное пользователя, последние добавленные сверху', async () => {
    await api().post('/api/favorites').set(bearer(tokens.userToken)).send({ productId: second.id });
    const res = await api().get('/api/favorites').set(bearer(tokens.userToken));
    expect(res.body.data.map(p => p.title)).toEqual(['Пуховик Urban', 'Кеды Canvas']);
    expect(res.body.data[0]).toHaveProperty('rating');
    const other = await api().get('/api/favorites').set(bearer(tokens.otherToken));
    expect(other.body.data).toEqual([]);
  });

  test.each([
    ['без productId', {}, 400], ['некорректный productId', { productId: 'abc' }, 400], ['несуществующий товар', { productId: 99999 }, 404]
  ])('POST: %s → %i', async (_, body, status) => {
    const res = await api().post('/api/favorites').set(bearer(tokens.userToken)).send(body);
    expect(res.status).toBe(status);
  });

  test('DELETE убирает товар, повторно — 404', async () => {
    expect((await api().delete(`/api/favorites/${first.id}`).set(bearer(tokens.userToken))).status).toBe(204);
    expect((await api().delete(`/api/favorites/${first.id}`).set(bearer(tokens.userToken))).status).toBe(404);
    const res = await api().get('/api/favorites').set(bearer(tokens.userToken));
    expect(res.body.data.map(p => p.id)).toEqual([second.id]);
  });

  test('удалённый товар пропадает из избранного', async () => {
    await api().delete(`/api/products/${second.id}`).set(bearer(tokens.adminToken));
    const res = await api().get('/api/favorites').set(bearer(tokens.userToken));
    expect(res.body.data).toEqual([]);
  });
});

const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');

let tokens;
let product;

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  product = await createProduct({ stock: 5 });
});

afterAll(() => sequelize.close());

describe('Корзина: полный CRUD', () => {
  let itemId;

  test('без токена корзина недоступна (401)', async () => {
    const res = await api().get('/api/cart');
    expect(res.status).toBe(401);
  });

  test('POST /api/cart/items добавляет позицию', async () => {
    const res = await api().post('/api/cart/items').set(bearer(tokens.userToken))
      .send({ productId: product.id, size: 'M', quantity: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data.item).toMatchObject({ productId: product.id, size: 'M', quantity: 2 });
    expect(res.body.data.total).toBeCloseTo(51);
    itemId = res.body.data.item.id;
  });

  test('GET /api/cart возвращает позиции только своего пользователя', async () => {
    const own = await api().get('/api/cart').set(bearer(tokens.userToken));
    expect(own.status).toBe(200);
    expect(own.body.data.items).toHaveLength(1);
    const other = await api().get('/api/cart').set(bearer(tokens.otherToken));
    expect(other.body.data.items).toHaveLength(0);
  });

  test('PUT /api/cart/items/:id меняет количество и размер', async () => {
    const res = await api().put(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken)).send({ quantity: 3, size: 'L' });
    expect(res.status).toBe(200);
    expect(res.body.data.item).toMatchObject({ quantity: 3, size: 'L' });
  });

  test('повторное добавление того же размера увеличивает количество', async () => {
    await api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: product.id, size: 'L', quantity: 1 });
    const cart = await api().get('/api/cart').set(bearer(tokens.userToken));
    expect(cart.body.data.items.find(i => i.id === itemId).quantity).toBe(4);
    await api().put(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken)).send({ quantity: 3 });
  });

  test('POST сверх остатка размера возвращает 409, у другого размера свой остаток', async () => {
    const res = await api().post('/api/cart/items').set(bearer(tokens.userToken))
      .send({ productId: product.id, size: 'L', quantity: 3 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('В корзине уже 3 из 5 доступных размера L');
    const other = await api().get(`/api/products/${product.id}`);
    expect(other.body.data.variantStock).toEqual({ '': { S: 5, M: 5, L: 2 } });
  });

  test.each([
    ['пустое тело', {}, 400],
    ['недоступный размер', { size: 'XXL' }, 400],
    ['размер, который уже есть в корзине', { size: 'S' }, 409],
    ['нулевое количество', { quantity: 0 }, 400]
  ])('PUT: %s → %i', async (_, body, status) => {
    const extra = await api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: product.id, size: 'S', quantity: 1 });
    const res = await api().put(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken)).send(body);
    expect(res.status).toBe(status);
    await api().delete(`/api/cart/items/${extra.body.data.item.id}`).set(bearer(tokens.userToken));
  });

  test('PUT с тем же размером ничего не ломает', async () => {
    const res = await api().put(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken)).send({ size: 'L' });
    expect(res.status).toBe(200);
    expect(res.body.data.item).toMatchObject({ size: 'L', quantity: 3 });
  });

  test('PUT сверх остатка на складе возвращает 409', async () => {
    const res = await api().put(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken)).send({ quantity: 6 });
    expect(res.status).toBe(409);
  });

  test('чужую позицию изменить нельзя (404)', async () => {
    const res = await api().put(`/api/cart/items/${itemId}`).set(bearer(tokens.otherToken)).send({ quantity: 1 });
    expect(res.status).toBe(404);
  });

  test('DELETE /api/cart/items/:id удаляет позицию, повторно — 404', async () => {
    const res = await api().delete(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken));
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(0);
    expect((await api().delete(`/api/cart/items/${itemId}`).set(bearer(tokens.userToken))).status).toBe(404);
  });

  test('DELETE /api/cart очищает корзину', async () => {
    await api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: product.id, size: 'S', quantity: 1 });
    const res = await api().delete('/api/cart').set(bearer(tokens.userToken));
    expect(res.status).toBe(204);
    const after = await api().get('/api/cart').set(bearer(tokens.userToken));
    expect(after.body.data.items).toHaveLength(0);
  });
});

describe('Корзина: валидация', () => {
  test.each([
    ['некорректный productId', { productId: 'abc', size: 'M', quantity: 1 }],
    ['несуществующий товар', { productId: 999999, size: 'M', quantity: 1 }],
    ['недоступный размер', { productId: 0, size: 'XXL', quantity: 1 }],
    ['нулевое количество', { productId: 0, size: 'M', quantity: 0 }],
    ['дробное количество', { productId: 0, size: 'M', quantity: 1.5 }]
  ])('POST возвращает 400: %s', async (_, body) => {
    const payload = { ...body, productId: body.productId === 0 ? product.id : body.productId };
    const res = await api().post('/api/cart/items').set(bearer(tokens.userToken)).send(payload);
    expect(res.status).toBe(400);
  });
});

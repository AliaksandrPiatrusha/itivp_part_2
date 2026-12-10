const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');
const { Product } = require('../src/db/models');

let tokens;
let product;

const customer = { name: 'Иван Петров', address: 'г. Минск, ул. Независимости, 25' };

const fillCart = (token, quantity = 2) => api().post('/api/cart/items').set(bearer(token))
  .send({ productId: product.id, size: 'M', quantity });

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  product = await createProduct({ price: 30, stock: 10 });
});

afterAll(() => sequelize.close());

describe('Заказы: полный CRUD', () => {
  let order;

  test('POST /api/orders с пустой корзиной возвращает 400', async () => {
    const res = await api().post('/api/orders').set(bearer(tokens.userToken)).send({ customer });
    expect(res.status).toBe(400);
  });

  test('POST /api/orders оформляет заказ, списывает остаток и очищает корзину', async () => {
    await fillCart(tokens.userToken, 2);
    const res = await api().post('/api/orders').set(bearer(tokens.userToken)).send({ customer });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'new',
      total: 60,
      customer: { name: customer.name, email: 'user@test.local', address: customer.address }
    });
    expect(res.body.data.items).toHaveLength(1);
    order = res.body.data;

    await product.reload();
    expect(product.stock).toBe(28);
    expect(product.variantStock).toEqual({ '': { S: 10, M: 8, L: 10 } });
    const cart = await api().get('/api/cart').set(bearer(tokens.userToken));
    expect(cart.body.data.items).toHaveLength(0);
  });

  test('GET /api/orders показывает пользователю только его заказы', async () => {
    await fillCart(tokens.otherToken, 1);
    await api().post('/api/orders').set(bearer(tokens.otherToken)).send({ customer });

    const own = await api().get('/api/orders').set(bearer(tokens.userToken));
    expect(own.status).toBe(200);
    expect(own.body.data.map(o => o.id)).toEqual([order.id]);

    const all = await api().get('/api/orders').set(bearer(tokens.adminToken));
    expect(all.body.data).toHaveLength(2);
  });

  test('GET /api/orders с фильтрами по статусу и покупателю', async () => {
    const byStatus = await api().get('/api/orders').query({ status: 'new' }).set(bearer(tokens.adminToken));
    expect(byStatus.body.data).toHaveLength(2);
    const byCustomer = await api().get('/api/orders').query({ customer: 'иван' }).set(bearer(tokens.adminToken));
    expect(byCustomer.body.data).toHaveLength(2);
    const nobody = await api().get('/api/orders').query({ customer: '%' }).set(bearer(tokens.adminToken));
    expect(nobody.body.data).toHaveLength(0);
    const unknown = await api().get('/api/orders').query({ status: 'lost' }).set(bearer(tokens.adminToken));
    expect(unknown.body.data).toEqual([]);
  });

  test('GET /api/orders/:id: свой заказ доступен, чужой — 404', async () => {
    const own = await api().get(`/api/orders/${order.id}`).set(bearer(tokens.userToken));
    expect(own.status).toBe(200);
    const foreign = await api().get(`/api/orders/${order.id}`).set(bearer(tokens.otherToken));
    expect(foreign.status).toBe(404);
  });

  test('PUT /api/orders/:id администратором обновляет заказ', async () => {
    const res = await api().put(`/api/orders/${order.id}`).set(bearer(tokens.adminToken)).send({
      customer: { ...order.customer, name: 'Пётр Иванов' },
      items: order.items.map(i => ({ ...i, quantity: 1 })),
      status: 'paid'
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'paid', total: 30, customer: { name: 'Пётр Иванов' } });
  });

  test('PATCH /api/orders/:id/status администратором меняет статус', async () => {
    const res = await api().patch(`/api/orders/${order.id}/status`).set(bearer(tokens.adminToken)).send({ status: 'shipped' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('shipped');
  });

  test('удалить товар, который есть в заказе, нельзя (409)', async () => {
    const res = await api().delete(`/api/products/${product.id}`).set(bearer(tokens.adminToken));
    expect(res.status).toBe(409);
    expect(await Product.findByPk(product.id)).not.toBeNull();
  });

  test('DELETE /api/orders/:id администратором удаляет заказ', async () => {
    const res = await api().delete(`/api/orders/${order.id}`).set(bearer(tokens.adminToken));
    expect(res.status).toBe(204);
    const after = await api().get(`/api/orders/${order.id}`).set(bearer(tokens.adminToken));
    expect(after.status).toBe(404);
  });

  test('операции с несуществующим заказом возвращают 404', async () => {
    const body = { customer: order.customer, items: order.items, status: 'paid' };
    expect((await api().put(`/api/orders/${order.id}`).set(bearer(tokens.adminToken)).send(body)).status).toBe(404);
    expect((await api().patch(`/api/orders/${order.id}/status`).set(bearer(tokens.adminToken)).send({ status: 'paid' })).status).toBe(404);
    expect((await api().delete(`/api/orders/${order.id}`).set(bearer(tokens.adminToken))).status).toBe(404);
  });

  test('товар в корзине забронирован: другим не достаётся, заказ его не списывает повторно', async () => {
    const scarce = await createProduct({ title: 'Последняя куртка', variantStock: { '': { S: 1, M: 2, L: 0 } } });
    await api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: scarce.id, size: 'M', quantity: 2 });
    await scarce.reload();
    expect(scarce.variantStock).toEqual({ '': { S: 1, M: 0, L: 0 } });
    expect(scarce.stock).toBe(1);

    const rival = await api().post('/api/cart/items').set(bearer(tokens.otherToken)).send({ productId: scarce.id, size: 'M', quantity: 1 });
    expect(rival.status).toBe(409);
    expect(rival.body.error.message).toBe('Товара размера M нет на складе');
    const otherSize = await api().post('/api/cart/items').set(bearer(tokens.otherToken)).send({ productId: scarce.id, size: 'S', quantity: 1 });
    expect(otherSize.status).toBe(201);
    await api().delete('/api/cart').set(bearer(tokens.otherToken));

    const res = await api().post('/api/orders').set(bearer(tokens.userToken)).send({ customer });
    expect(res.status).toBe(201);
    await scarce.reload();
    expect(scarce.stock).toBe(1);
  });

  test('очистка корзины возвращает товар на склад в тот же цвет и размер', async () => {
    const coat = await createProduct({ title: 'Пальто', colors: ['чёрный', 'бежевый'], sizes: ['M', 'L'], stock: 2 });
    await api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: coat.id, size: 'L', color: 'бежевый', quantity: 2 });
    await coat.reload();
    expect(coat.variantStock).toEqual({ 'чёрный': { M: 2, L: 2 }, 'бежевый': { M: 2, L: 0 } });
    expect(coat.stock).toBe(6);
    await api().delete('/api/cart').set(bearer(tokens.userToken));
    await coat.reload();
    expect(coat.variantStock).toEqual({ 'чёрный': { M: 2, L: 2 }, 'бежевый': { M: 2, L: 2 } });
    expect(coat.stock).toBe(8);
  });
});
describe('Заказы: валидация', () => {
  beforeAll(() => fillCart(tokens.userToken, 1));

  test.each([
    ['без данных покупателя', {}],
    ['адрес без «г.» или «ул.»', { customer: { ...customer, address: 'Минск' } }],
    ['пустое имя', { customer: { ...customer, name: '   ' } }],
    ['имя длиннее 100 символов', { customer: { ...customer, name: 'x'.repeat(101) } }],
    ['неверный email', { customer: { ...customer, email: 'bad' } }]
  ])('POST возвращает 400: %s', async (_, body) => {
    const res = await api().post('/api/orders').set(bearer(tokens.userToken)).send(body);
    expect(res.status).toBe(400);
  });

  test('PUT с недопустимым статусом возвращает 400', async () => {
    const created = await api().post('/api/orders').set(bearer(tokens.userToken)).send({ customer });
    const res = await api().put(`/api/orders/${created.body.data.id}`).set(bearer(tokens.adminToken))
      .send({ customer: created.body.data.customer, items: created.body.data.items, status: 'lost' });
    expect(res.status).toBe(400);
  });
});

describe('Заказы и пользователи: доступ обычного пользователя к админским операциям', () => {
  let orderId;

  beforeAll(async () => {
    await fillCart(tokens.userToken, 1);
    const res = await api().post('/api/orders').set(bearer(tokens.userToken)).send({ customer });
    orderId = res.body.data.id;
  });

  test.each([
    ['PUT заказа', () => api().put(`/api/orders/${orderId}`).send({ customer, items: [], status: 'paid' })],
    ['PATCH статуса', () => api().patch(`/api/orders/${orderId}/status`).send({ status: 'delivered' })],
    ['DELETE заказа', () => api().delete(`/api/orders/${orderId}`)],
    ['список пользователей', () => api().get('/api/users')],
    ['смена роли', () => api().patch('/api/users/1/role').send({ role: 'admin' })],
    ['удаление пользователя', () => api().delete('/api/users/1')]
  ])('403: %s', async (_, makeRequest) => {
    const res = await makeRequest().set(bearer(tokens.userToken));
    expect(res.status).toBe(403);
  });
});

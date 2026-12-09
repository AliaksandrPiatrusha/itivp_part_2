const { api, resetDb, setupUsers, bearer, connectTestMongo, closeAll } = require('./helpers');
const Product = require('../src/mongo/models/Product');
const Order = require('../src/mongo/models/Order');

let ctx;
let shirt;
let jeans;

const customer = { name: 'Анна Смирнова', address: 'ул. Ленина, 10' };

beforeAll(async () => {
  await resetDb();
  ctx = await setupUsers();
  await connectTestMongo();
  shirt = await Product.create({ title: 'Футболка', category: 'tshirts', sizes: ['S', 'M'], price: 20, stock: 3 });
  jeans = await Product.create({ title: 'Джинсы', category: 'jeans', sizes: ['M'], price: 100, stock: 1 });
});

afterAll(closeAll);

describe('MongoDB: корзина — полный CRUD', () => {
  let itemId;

  test('GET пустой корзины', async () => {
    const res = await api().get('/api/mongo/cart').set(bearer(ctx.userToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ userId: ctx.user.id, items: [], total: 0 });
  });

  test('POST добавляет позицию (количество по умолчанию 1)', async () => {
    const res = await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'M' });
    expect(res.status).toBe(201);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({ size: 'M', quantity: 1, price: 20 });
    itemId = res.body.data.items[0]._id;
  });

  test('повторное добавление того же размера увеличивает количество', async () => {
    const res = await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'M', quantity: 1 });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].quantity).toBe(2);
  });

  test('GET корзины подставляет данные товара и сумму', async () => {
    const res = await api().get('/api/mongo/cart').set(bearer(ctx.userToken));
    expect(res.body.data.items[0].product).toMatchObject({ title: 'Футболка', stock: 3 });
    expect(res.body.data.total).toBe(40);
  });

  test('POST сверх остатка → 409', async () => {
    const res = await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'S', quantity: 2 });
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual({ stock: 3, inCart: 2 });
  });

  test('PATCH меняет количество, сверх остатка → 409', async () => {
    const ok = await api().patch(`/api/mongo/cart/items/${itemId}`).set(bearer(ctx.userToken)).send({ quantity: 3 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.items[0].quantity).toBe(3);
    const tooMany = await api().patch(`/api/mongo/cart/items/${itemId}`).set(bearer(ctx.userToken)).send({ quantity: 4 });
    expect(tooMany.status).toBe(409);
    const less = await api().patch(`/api/mongo/cart/items/${itemId}`).set(bearer(ctx.userToken)).send({ quantity: 1 });
    expect(less.body.data.items[0].quantity).toBe(1);
  });

  test.each([
    ['некорректный productId', { productId: '1', size: 'M' }, 400],
    ['несуществующий товар', { productId: '64b7f0c2a1b2c3d4e5f60718', size: 'M' }, 404],
    ['недоступный размер', { productId: 'shirt', size: 'XL' }, 400],
    ['нулевое количество', { productId: 'shirt', size: 'M', quantity: 0 }, 400],
    ['без размера', { productId: 'shirt' }, 400]
  ])('POST: %s → %i', async (_, body, status) => {
    const payload = { ...body, productId: body.productId === 'shirt' ? shirt.id : body.productId };
    const res = await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send(payload);
    expect(res.status).toBe(status);
  });

  test('чужую позицию изменить и удалить нельзя (404)', async () => {
    expect((await api().patch(`/api/mongo/cart/items/${itemId}`).set(bearer(ctx.otherToken)).send({ quantity: 1 })).status).toBe(404);
    expect((await api().delete(`/api/mongo/cart/items/${itemId}`).set(bearer(ctx.otherToken))).status).toBe(404);
  });

  test('DELETE позиции и очистка корзины', async () => {
    const removed = await api().delete(`/api/mongo/cart/items/${itemId}`).set(bearer(ctx.userToken));
    expect(removed.status).toBe(200);
    expect(removed.body.data.items).toHaveLength(0);
    await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'S' });
    expect((await api().delete('/api/mongo/cart').set(bearer(ctx.userToken))).status).toBe(204);
    expect((await api().get('/api/mongo/cart').set(bearer(ctx.userToken))).body.data.items).toHaveLength(0);
  });

  test('без токена корзина недоступна (401)', async () => {
    expect((await api().get('/api/mongo/cart')).status).toBe(401);
  });
});

describe('MongoDB: заказы — полный CRUD', () => {
  let orderId;

  test('пустую корзину оформить нельзя (400)', async () => {
    const res = await api().post('/api/mongo/orders').set(bearer(ctx.userToken)).send({ customer });
    expect(res.status).toBe(400);
  });

  test('POST резервирует остаток и очищает корзину', async () => {
    await api().post('/api/mongo/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'M', quantity: 2 });
    const res = await api().post('/api/mongo/orders').set(bearer(ctx.userToken)).send({ customer });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'new', total: 40, customer: { email: 'user@test.local' } });
    orderId = res.body.data.id;
    expect((await Product.findById(shirt.id)).stock).toBe(1);
    expect((await api().get('/api/mongo/cart').set(bearer(ctx.userToken))).body.data.items).toHaveLength(0);
  });

  test('при нехватке остатка заказ не создаётся, резерв откатывается', async () => {
    await api().post('/api/mongo/cart/items').set(bearer(ctx.otherToken)).send({ productId: shirt.id, size: 'S', quantity: 1 });
    await api().post('/api/mongo/cart/items').set(bearer(ctx.otherToken)).send({ productId: jeans.id, size: 'M', quantity: 1 });
    await Product.updateOne({ _id: jeans.id }, { stock: 0 });

    const res = await api().post('/api/mongo/orders').set(bearer(ctx.otherToken)).send({ customer });
    expect(res.status).toBe(409);
    expect((await Product.findById(shirt.id)).stock).toBe(1);
    expect(await Order.countDocuments({ userId: ctx.other.id })).toBe(0);

    await Product.updateOne({ _id: jeans.id }, { stock: 1 });
    const ok = await api().post('/api/mongo/orders').set(bearer(ctx.otherToken)).send({ customer: { ...customer, name: 'Борис' } });
    expect(ok.status).toBe(201);
  });

  test('GET списка: пользователь видит свои, администратор — все, работают фильтры', async () => {
    const own = await api().get('/api/mongo/orders').set(bearer(ctx.userToken));
    expect(own.body.data.map(o => o.id)).toEqual([orderId]);
    const all = await api().get('/api/mongo/orders').set(bearer(ctx.adminToken));
    expect(all.body.data).toHaveLength(2);
    const byCustomer = await api().get('/api/mongo/orders').query({ customer: 'борис' }).set(bearer(ctx.adminToken));
    expect(byCustomer.body.data).toHaveLength(1);
    const byStatus = await api().get('/api/mongo/orders').query({ status: 'paid' }).set(bearer(ctx.adminToken));
    expect(byStatus.body.data).toHaveLength(0);
    const unknownStatus = await api().get('/api/mongo/orders').query({ status: 'lost' }).set(bearer(ctx.adminToken));
    expect(unknownStatus.body.data).toEqual([]);
  });

  test('GET одного заказа: свой — 200, чужой — 404', async () => {
    const own = await api().get(`/api/mongo/orders/${orderId}`).set(bearer(ctx.userToken));
    expect(own.status).toBe(200);
    expect(own.body.data.items[0].product).toMatchObject({ title: 'Футболка' });
    expect((await api().get(`/api/mongo/orders/${orderId}`).set(bearer(ctx.otherToken))).status).toBe(404);
  });

  test('PUT администратором пересчитывает сумму', async () => {
    const res = await api().put(`/api/mongo/orders/${orderId}`).set(bearer(ctx.adminToken)).send({
      customer: { ...customer, email: 'anna@test.local' },
      items: [{ productId: shirt.id, title: 'Футболка', size: 'M', price: 20, quantity: 3 }],
      status: 'paid'
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ total: 60, status: 'paid', customer: { email: 'anna@test.local' } });
  });

  test.each([
    ['недопустимый статус', { status: 'lost' }],
    ['пустые позиции', { items: [] }],
    ['отрицательная цена', { items: [{ productId: '64b7f0c2a1b2c3d4e5f60718', title: 'x', size: 'M', price: -1, quantity: 1 }] }],
    ['адрес без «г.»', { customer: { ...customer, address: 'Минск' } }]
  ])('PUT → 400: %s', async (_, patch) => {
    const body = {
      customer,
      items: [{ productId: shirt.id, title: 'Футболка', size: 'M', price: 20, quantity: 1 }],
      status: 'paid',
      ...patch
    };
    const res = await api().put(`/api/mongo/orders/${orderId}`).set(bearer(ctx.adminToken)).send(body);
    expect(res.status).toBe(400);
  });

  test('PATCH статуса добавляет запись в историю', async () => {
    const res = await api().patch(`/api/mongo/orders/${orderId}/status`).set(bearer(ctx.adminToken)).send({ status: 'shipped' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('shipped');
    expect(res.body.data.statusHistory.map(s => s.status)).toContain('shipped');
    expect((await api().patch(`/api/mongo/orders/${orderId}/status`).set(bearer(ctx.adminToken)).send({ status: 'x' })).status).toBe(400);
  });

  test('GET /orders/stats: агрегаты по статусам и топ товаров', async () => {
    const res = await api().get('/api/mongo/orders/stats').set(bearer(ctx.adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.byStatus).toEqual(expect.arrayContaining([
      expect.objectContaining({ _id: 'shipped', orders: 1, revenue: 60 }),
      expect.objectContaining({ _id: 'new', orders: 1 })
    ]));
    expect(res.body.data.topProducts[0]).toMatchObject({ title: 'Футболка', quantity: 4 });
  });

  test('обычному пользователю админские операции запрещены (403)', async () => {
    const id = orderId;
    const requests = [
      api().get('/api/mongo/orders/stats'),
      api().put(`/api/mongo/orders/${id}`).send({}),
      api().patch(`/api/mongo/orders/${id}/status`).send({ status: 'paid' }),
      api().delete(`/api/mongo/orders/${id}`)
    ];
    for (const req of requests) {
      expect((await req.set(bearer(ctx.userToken))).status).toBe(403);
    }
  });

  test('DELETE администратором, повторно — 404', async () => {
    const res = await api().delete(`/api/mongo/orders/${orderId}`).set(bearer(ctx.adminToken));
    expect(res.status).toBe(200);
    expect((await api().delete(`/api/mongo/orders/${orderId}`).set(bearer(ctx.adminToken))).status).toBe(404);
    expect((await api().patch(`/api/mongo/orders/${orderId}/status`).set(bearer(ctx.adminToken)).send({ status: 'paid' })).status).toBe(404);
    expect((await api().get('/api/mongo/orders/bad-id').set(bearer(ctx.adminToken))).status).toBe(400);
  });
});

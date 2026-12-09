const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');
const { Order, CartItem } = require('../src/db/models');

let ctx;

beforeAll(async () => {
  await resetDb();
  ctx = await setupUsers();
});

afterAll(() => sequelize.close());

describe('Пользователи: администрирование /api/users', () => {
  test('GET /api/users возвращает список без хешей паролей', async () => {
    const res = await api().get('/api/users').set(bearer(ctx.adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.map(u => u.email)).toEqual(['admin@test.local', 'user@test.local', 'other@test.local']);
    res.body.data.forEach(u => expect(u.passwordHash).toBeUndefined());
  });

  test('без токена список недоступен (401)', async () => {
    const res = await api().get('/api/users');
    expect(res.status).toBe(401);
  });

  test('PATCH /api/users/:id/role меняет роль', async () => {
    const res = await api().patch(`/api/users/${ctx.other.id}/role`).set(bearer(ctx.adminToken)).send({ role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('admin');
    const back = await api().patch(`/api/users/${ctx.other.id}/role`).set(bearer(ctx.adminToken)).send({ role: 'user' });
    expect(back.body.data.role).toBe('user');
  });

  test.each([
    ['недопустимая роль', () => ({ id: ctx.user.id, body: { role: 'root' } }), 400],
    ['без поля role', () => ({ id: ctx.user.id, body: {} }), 400],
    ['собственная роль', () => ({ id: ctx.admin.id, body: { role: 'user' } }), 400],
    ['несуществующий пользователь', () => ({ id: 999999, body: { role: 'admin' } }), 404],
    ['некорректный id', () => ({ id: 'abc', body: { role: 'admin' } }), 400]
  ])('PATCH роли: %s → %i', async (_, make, status) => {
    const { id, body } = make();
    const res = await api().patch(`/api/users/${id}/role`).set(bearer(ctx.adminToken)).send(body);
    expect(res.status).toBe(status);
  });

  test('DELETE собственной учётной записи запрещён (400)', async () => {
    const res = await api().delete(`/api/users/${ctx.admin.id}`).set(bearer(ctx.adminToken));
    expect(res.status).toBe(400);
  });

  test('DELETE несуществующего пользователя возвращает 404', async () => {
    const res = await api().delete('/api/users/999999').set(bearer(ctx.adminToken));
    expect(res.status).toBe(404);
  });

  test('DELETE удаляет пользователя, его корзину, а заказы сохраняет без владельца', async () => {
    const product = await createProduct();
    await api().post('/api/cart/items').set(bearer(ctx.otherToken)).send({ productId: product.id, size: 'M', quantity: 1 });
    await api().post('/api/orders').set(bearer(ctx.otherToken)).send({ customer: { name: 'Другой', address: 'г. Гомель' } });
    await api().post('/api/cart/items').set(bearer(ctx.otherToken)).send({ productId: product.id, size: 'S', quantity: 1 });

    const res = await api().delete(`/api/users/${ctx.other.id}`).set(bearer(ctx.adminToken));
    expect(res.status).toBe(204);

    expect(await CartItem.count({ where: { userId: ctx.other.id } })).toBe(0);
    const orders = await Order.findAll();
    expect(orders).toHaveLength(1);
    expect(orders[0].userId).toBeNull();
  });

  test('токен удалённого пользователя больше не открывает профиль (401)', async () => {
    const res = await api().get('/api/profile').set(bearer(ctx.otherToken));
    expect(res.status).toBe(401);
  });
});

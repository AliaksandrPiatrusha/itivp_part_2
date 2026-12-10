const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');
const { Order, OrderItem, Review, CartItem } = require('../src/db/models');
const stats = require('../src/models/stats.model');

const NOW = new Date('2026-12-10T12:00:00+03:00');
const daysAgo = days => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

let tokens;
let hoodie;
let jeans;

const placeOrder = async ({ at, status = 'delivered', email = 'a@test.local', lines }) => {
  const total = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const order = await Order.create({ customerName: 'Покупатель', customerEmail: email, customerAddress: 'Минск', status, total });
  await OrderItem.bulkCreate(lines.map(l => ({ orderId: order.id, size: 'M', color: '', ...l })));
  await sequelize.query('UPDATE "Orders" SET "createdAt" = :at WHERE id = :id', { replacements: { at, id: order.id } });
  return order;
};

const review = async (userId, productId, rating, at) => {
  const row = await Review.create({ userId, productId, rating });
  await sequelize.query('UPDATE "Reviews" SET "createdAt" = :at WHERE id = :id', { replacements: { at, id: row.id } });
};

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  hoodie = await createProduct({ title: 'Худи', category: 'hoodies', price: 50, stock: 1 });
  jeans = await createProduct({ title: 'Джинсы', category: 'jeans', price: 100, stock: 20 });
  const h = { productId: hoodie.id, title: 'Худи', price: 50 };
  const j = { productId: jeans.id, title: 'Джинсы', price: 100 };

  await placeOrder({ at: daysAgo(1), lines: [{ ...h, quantity: 2 }] });
  await placeOrder({ at: daysAgo(3), email: 'b@test.local', lines: [{ ...j, quantity: 1 }, { ...h, quantity: 1 }] });
  await placeOrder({ at: daysAgo(4), status: 'cancelled', lines: [{ ...j, quantity: 5 }] });
  await placeOrder({ at: daysAgo(10), status: 'new', email: 'B@test.local', lines: [{ ...j, quantity: 1 }] });
  await placeOrder({ at: daysAgo(40), lines: [{ ...j, quantity: 2 }] });
  await placeOrder({ at: daysAgo(400), lines: [{ ...j, quantity: 9 }] });

  await review(tokens.user.id, hoodie.id, 2, daysAgo(45));
  await review(tokens.other.id, hoodie.id, 5, daysAgo(2));
  await review(tokens.user.id, jeans.id, 4, daysAgo(5));

  await CartItem.create({ userId: tokens.user.id, productId: jeans.id, title: 'Джинсы', size: 'M', color: '', price: 100, quantity: 2 });
});

afterAll(() => sequelize.close());

describe('GET /api/stats', () => {
  test('только для администратора', async () => {
    expect((await api().get('/api/stats')).status).toBe(401);
    expect((await api().get('/api/stats').set(bearer(tokens.userToken))).status).toBe(403);
  });

  test('недопустимый период → 400', async () => {
    const res = await api().get('/api/stats').query({ days: 5 }).set(bearer(tokens.adminToken));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Параметр days должен быть одним из: 7, 30, 90, 365');
    expect((await api().get('/api/stats').query({ days: 'abc' }).set(bearer(tokens.adminToken))).status).toBe(400);
  });

  test('по умолчанию 30 дней по дням', async () => {
    const res = await api().get('/api/stats').set(bearer(tokens.adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.period).toMatchObject({ days: 30, bucket: 'day' });
    expect(res.body.data.sales).toHaveLength(30);
  });
});

describe('Расчёт статистики', () => {
  test('итоги за 30 дней без отменённых и сравнение с прошлыми 30 днями', async () => {
    const data = await stats.summary({ days: 30, now: NOW });
    expect(data.period).toEqual({ days: 30, bucket: 'day', from: '2026-11-11', to: '2026-12-10' });
    expect(data.totals).toEqual({ revenue: 350, orders: 3, items: 5, avgOrder: 116.67, customers: 2, cancelled: 1 });
    expect(data.previous).toMatchObject({ revenue: 200, orders: 1, items: 2 });
    expect(data.byStatus).toEqual({ new: 1, paid: 0, shipped: 0, delivered: 2, cancelled: 1 });
  });

  test('продажи по дням: пустые дни нулевые, сумма совпадает с итогом', async () => {
    const data = await stats.summary({ days: 30, now: NOW });
    expect(data.sales[data.sales.length - 1]).toEqual({ date: '2026-12-10', revenue: 0, orders: 0, items: 0 });
    expect(data.sales.find(s => s.date === '2026-12-09')).toEqual({ date: '2026-12-09', revenue: 100, orders: 1, items: 2 });
    expect(data.sales.reduce((s, r) => s + r.revenue, 0)).toBe(350);
  });

  test('лидеры продаж и категории с динамикой к прошлому периоду', async () => {
    const data = await stats.summary({ days: 30, now: NOW });
    expect(data.topProducts.map(p => [p.title, p.quantity, p.revenue, p.prevRevenue])).toEqual([
      ['Джинсы', 2, 200, 200],
      ['Худи', 3, 150, 0]
    ]);
    expect(data.categories).toEqual([
      { category: 'jeans', revenue: 200, quantity: 2 },
      { category: 'hoodies', revenue: 150, quantity: 3 }
    ]);
  });

  test('отзывы: средняя за период, распределение, нарастающая средняя и тенденция по товару', async () => {
    const { reviews } = await stats.summary({ days: 30, now: NOW });
    expect(reviews).toMatchObject({ count: 2, prevCount: 1, avg: 4.5, prevAvg: 2, overallAvg: 3.67, total: 3 });
    expect(reviews.distribution.map(d => d.count)).toEqual([0, 0, 0, 1, 1]);
    expect(reviews.series[0].runningAvg).toBe(2);
    expect(reviews.series[reviews.series.length - 1].runningAvg).toBe(3.67);
    const hoodieRow = reviews.products.find(p => p.productId === hoodie.id);
    expect(hoodieRow).toMatchObject({ count: 2, avg: 3.5, recentCount: 1, recentAvg: 5, beforeAvg: 2 });
  });

  test('год — по месяцам, 90 дней — по неделям', async () => {
    const year = await stats.summary({ days: 365, now: NOW });
    expect(year.period.bucket).toBe('month');
    expect(year.sales).toHaveLength(13);
    expect(year.sales[0].date).toBe('2025-12-01');
    expect(year.previous.revenue).toBe(900);
    const quarter = await stats.summary({ days: 90, now: NOW });
    expect(quarter.period.bucket).toBe('week');
    expect(quarter.sales.every(s => new Date(`${s.date}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
    expect(quarter.totals.revenue).toBe(550);
  });

  test('корзины и заканчивающиеся товары', async () => {
    const data = await stats.summary({ days: 7, now: NOW });
    expect(data.carts).toEqual({ items: 2, value: 200, customers: 1 });
    expect(data.lowStock.map(p => [p.title, p.stock])).toEqual([['Худи', 3]]);
  });
});

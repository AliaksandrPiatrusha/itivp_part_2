const { Op } = require('sequelize');
const { Order, OrderItem, Product, Review, CartItem } = require('../db/models');

const PERIODS = [7, 30, 90, 365];
const DAY = 24 * 60 * 60 * 1000;
const TZ_OFFSET = '+03:00';
const LOW_STOCK = 5;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Minsk' });
const dayKey = date => dayFormat.format(date);
const startOfDay = key => new Date(`${key}T00:00:00${TZ_OFFSET}`);

const bucketOf = days => (days <= 31 ? 'day' : days <= 120 ? 'week' : 'month');

const bucketKey = (key, bucket) => {
  if (bucket === 'month') return `${key.slice(0, 7)}-01`;
  if (bucket === 'week') {
    const date = new Date(`${key}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return date.toISOString().slice(0, 10);
  }
  return key;
};

const round = (value, digits = 2) => Number(value.toFixed(digits));
const average = list => (list.length ? round(list.reduce((s, n) => s + n, 0) / list.length) : null);

const summarize = orders => {
  const valid = orders.filter(o => o.status !== 'cancelled');
  const revenue = round(valid.reduce((s, o) => s + Number(o.total), 0));
  const items = valid.reduce((s, o) => s + o.items.reduce((n, i) => n + i.quantity, 0), 0);
  return {
    revenue,
    orders: valid.length,
    items,
    avgOrder: valid.length ? round(revenue / valid.length) : 0,
    customers: new Set(valid.map(o => o.customerEmail.toLowerCase())).size,
    cancelled: orders.length - valid.length
  };
};

const productStats = (orders, products) => {
  const map = new Map();
  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items) {
      const row = map.get(item.productId) || { quantity: 0, revenue: 0, title: item.title };
      row.quantity += item.quantity;
      row.revenue += Number(item.price) * item.quantity;
      map.set(item.productId, row);
    }
  }
  return [...map].map(([productId, row]) => {
    const product = products.get(productId);
    return {
      productId,
      title: product?.title ?? row.title,
      category: product?.category ?? null,
      imageUrl: product?.imageUrl ?? '',
      quantity: row.quantity,
      revenue: round(row.revenue)
    };
  });
};

const summary = async ({ days = 30, now = new Date() } = {}) => {
  const bucket = bucketOf(days);
  const today = dayKey(now);
  const from = startOfDay(dayKey(new Date(startOfDay(today).getTime() - (days - 1) * DAY + DAY / 2)));
  const prevFrom = new Date(from.getTime() - days * DAY);

  const keys = [];
  for (let t = from.getTime() + DAY / 2; t <= now.getTime() + DAY / 2; t += DAY) {
    const key = bucketKey(dayKey(new Date(t)), bucket);
    if (!keys.includes(key)) keys.push(key);
  }

  const [orders, productList, reviews, cartItems] = await Promise.all([
    Order.findAll({
      where: { createdAt: { [Op.gte]: prevFrom } },
      include: [{ model: OrderItem, as: 'items', attributes: ['productId', 'title', 'price', 'quantity'] }],
      order: [['createdAt', 'ASC']]
    }),
    Product.findAll({ attributes: ['id', 'title', 'category', 'imageUrl', 'stock', 'variantStock'] }),
    Review.findAll({ attributes: ['productId', 'rating', 'createdAt'], order: [['createdAt', 'ASC']] }),
    CartItem.findAll({ attributes: ['userId', 'price', 'quantity'] })
  ]);
  const products = new Map(productList.map(p => [p.id, p]));

  const current = orders.filter(o => o.createdAt >= from);
  const previous = orders.filter(o => o.createdAt < from);

  const series = new Map(keys.map(key => [key, { date: key, revenue: 0, orders: 0, items: 0 }]));
  for (const order of current) {
    if (order.status === 'cancelled') continue;
    const row = series.get(bucketKey(dayKey(order.createdAt), bucket));
    if (!row) continue;
    row.revenue = round(row.revenue + Number(order.total));
    row.orders += 1;
    row.items += order.items.reduce((n, i) => n + i.quantity, 0);
  }

  const prevByProduct = new Map(productStats(previous, products).map(p => [p.productId, p]));
  const top = productStats(current, products)
    .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
    .slice(0, 6)
    .map(p => ({ ...p, prevQuantity: prevByProduct.get(p.productId)?.quantity ?? 0, prevRevenue: prevByProduct.get(p.productId)?.revenue ?? 0 }));

  const categories = new Map();
  for (const p of productStats(current, products)) {
    const key = p.category ?? 'other';
    const row = categories.get(key) || { category: key, revenue: 0, quantity: 0 };
    row.revenue = round(row.revenue + p.revenue);
    row.quantity += p.quantity;
    categories.set(key, row);
  }

  const byStatus = Object.fromEntries(Order.STATUSES.map(s => [s, 0]));
  for (const order of current) byStatus[order.status] += 1;

  const recentReviews = reviews.filter(r => r.createdAt >= from);
  const prevReviews = reviews.filter(r => r.createdAt >= prevFrom && r.createdAt < from);
  const reviewSeries = new Map(keys.map(key => [key, []]));
  for (const review of recentReviews) reviewSeries.get(bucketKey(dayKey(review.createdAt), bucket))?.push(review.rating);

  const reviewProducts = new Map();
  for (const review of reviews) {
    const row = reviewProducts.get(review.productId) || { all: [], recent: [], before: [] };
    row.all.push(review.rating);
    (review.createdAt >= from ? row.recent : row.before).push(review.rating);
    reviewProducts.set(review.productId, row);
  }

  const lowStock = productList
    .map(p => ({
      productId: p.id,
      title: p.title,
      imageUrl: p.imageUrl,
      stock: p.stock,
      soldOutVariants: Object.values(p.variantStock || {}).flatMap(sizes => Object.values(sizes)).filter(n => n === 0).length
    }))
    .filter(p => p.stock <= LOW_STOCK || p.soldOutVariants > 0)
    .sort((a, b) => a.stock - b.stock || b.soldOutVariants - a.soldOutVariants)
    .slice(0, 8);

  return {
    period: { days, bucket, from: dayKey(from), to: today },
    totals: summarize(current),
    previous: summarize(previous),
    sales: [...series.values()],
    byStatus,
    topProducts: top,
    categories: [...categories.values()].sort((a, b) => b.revenue - a.revenue),
    reviews: {
      count: recentReviews.length,
      prevCount: prevReviews.length,
      avg: average(recentReviews.map(r => r.rating)),
      prevAvg: average(prevReviews.map(r => r.rating)),
      overallAvg: average(reviews.map(r => r.rating)),
      total: reviews.length,
      distribution: [1, 2, 3, 4, 5].map(rating => ({ rating, count: recentReviews.filter(r => r.rating === rating).length })),
      series: (() => {
        const running = reviews.filter(r => r.createdAt < from).map(r => r.rating);
        return [...reviewSeries].map(([date, ratings]) => {
          running.push(...ratings);
          return { date, count: ratings.length, avg: average(ratings), runningAvg: average(running) };
        });
      })(),
      products: [...reviewProducts]
        .map(([productId, row]) => ({
          productId,
          title: products.get(productId)?.title ?? `Товар №${productId}`,
          imageUrl: products.get(productId)?.imageUrl ?? '',
          count: row.all.length,
          avg: average(row.all),
          recentCount: row.recent.length,
          recentAvg: average(row.recent),
          beforeAvg: average(row.before)
        }))
        .sort((a, b) => b.recentCount - a.recentCount || b.count - a.count)
        .slice(0, 8)
    },
    carts: {
      items: cartItems.reduce((s, i) => s + i.quantity, 0),
      value: round(cartItems.reduce((s, i) => s + Number(i.price) * i.quantity, 0)),
      customers: new Set(cartItems.map(i => i.userId)).size
    },
    lowStock
  };
};

module.exports = { PERIODS, summary };

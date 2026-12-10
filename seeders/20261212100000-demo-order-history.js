'use strict';

const DAY = 24 * 60 * 60 * 1000;
const MARK_PHONE = '+375290000000';
const DEMO_USER = process.env.DEMO_USER_EMAIL || 'user@shop.local';
const NAMES = ['Анна Ковалёва', 'Дмитрий Новик', 'Ольга Жук', 'Павел Мороз', 'Ирина Лис', 'Максим Гурин', 'Елена Шуба', 'Сергей Рак'];
const STREETS = ['пр. Независимости', 'ул. Немига', 'ул. Сурганова', 'пр. Победителей', 'ул. Притыцкого', 'ул. Кальварийская'];

const random = seed => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const parse = value => (typeof value === 'string' ? JSON.parse(value) : value) || [];

const statusFor = (age, rnd) => {
  if (rnd() < 0.06) return 'cancelled';
  if (age > 14) return 'delivered';
  if (age > 6) return 'shipped';
  if (age > 2) return 'paid';
  return 'new';
};

module.exports = {
  async up(queryInterface) {
    const [[{ count }]] = await queryInterface.sequelize.query(`SELECT count(*)::int AS count FROM "Orders" WHERE "customerPhone" = '${MARK_PHONE}'`);
    if (count > 0) return;
    const [products] = await queryInterface.sequelize.query('SELECT id, title, price, sizes, colors FROM "Products" ORDER BY id');
    const [users] = await queryInterface.sequelize.query(
      `SELECT id, email FROM "Users" WHERE role = 'user' AND email <> :email ORDER BY id`,
      { replacements: { email: DEMO_USER } }
    );
    if (products.length === 0 || users.length === 0) return;

    const rnd = random(20261212);
    const pick = list => list[Math.floor(rnd() * list.length)];
    const now = Date.now();
    const orders = [];
    const items = [];

    for (let age = 364; age >= 1; age -= 1) {
      const growth = 0.15 + 0.45 * ((364 - age) / 364);
      const date = new Date(now - age * DAY);
      const weekend = [0, 6].includes(date.getDay()) ? 0.15 : 0;
      const december = date.getMonth() === 11 ? 0.2 : 0;
      let chance = growth + weekend + december;
      while (chance > 0) {
        if (rnd() < Math.min(chance, 1)) {
          const user = users[Math.floor(rnd() * users.length)];
          const lines = [];
          const lineCount = 1 + Math.floor(rnd() * 3);
          for (let i = 0; i < lineCount; i += 1) {
            const product = products[Math.floor(Math.pow(rnd(), 1.6) * products.length)];
            if (lines.some(l => l.productId === product.id)) continue;
            lines.push({
              productId: product.id,
              title: product.title,
              size: pick(parse(product.sizes)) || 'M',
              color: pick(parse(product.colors)) || '',
              price: Number(product.price),
              quantity: rnd() < 0.8 ? 1 : 2
            });
          }
          const createdAt = new Date(date.getTime() + Math.floor(rnd() * 10 * 60 * 60 * 1000));
          const total = Number(lines.reduce((s, l) => s + l.price * l.quantity, 0).toFixed(2));
          orders.push({
            row: {
              userId: user.id,
              customerName: pick(NAMES),
              customerEmail: user.email,
              customerPhone: MARK_PHONE,
              customerAddress: `г. Минск, ${pick(STREETS)}, ${1 + Math.floor(rnd() * 120)}`,
              status: statusFor(age, rnd),
              total,
              createdAt,
              updatedAt: createdAt
            },
            lines
          });
        }
        chance -= 1;
      }
    }

    const inserted = await queryInterface.bulkInsert('Orders', orders.map(o => o.row), { returning: ['id'] });
    inserted.forEach((row, index) => {
      for (const line of orders[index].lines) {
        items.push({ ...line, orderId: row.id, createdAt: orders[index].row.createdAt, updatedAt: orders[index].row.createdAt });
      }
    });
    await queryInterface.bulkInsert('OrderItems', items);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DELETE FROM "Orders" WHERE "customerPhone" = '${MARK_PHONE}'`);
  }
};

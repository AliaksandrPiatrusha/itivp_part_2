'use strict';

const { splitEvenly } = require('../src/utils/stock');

const parse = value => (typeof value === 'string' ? JSON.parse(value) : value) || {};

const load = async queryInterface => {
  const [products] = await queryInterface.sequelize.query('SELECT id, colors, stock, "colorStock" FROM "Products"');
  const [carts] = await queryInterface.sequelize.query(
    'SELECT "productId", color, SUM(quantity)::int AS quantity FROM "CartItems" GROUP BY "productId", color'
  );
  return { products, carts };
};

const save = (queryInterface, id, stock, colorStock) =>
  queryInterface.bulkUpdate('Products', { stock, colorStock: JSON.stringify(colorStock) }, { id });

const apply = async (queryInterface, sign) => {
  const { products, carts } = await load(queryInterface);
  for (const product of products) {
    const colors = parse(product.colors);
    const held = carts.filter(c => c.productId === product.id);
    if (colors.length === 0) {
      const inCarts = held.reduce((sum, c) => sum + c.quantity, 0);
      await save(queryInterface, product.id, Math.max(0, product.stock - sign * inCarts), {});
      continue;
    }
    const byColor = sign > 0 ? splitEvenly(product.stock, colors) : parse(product.colorStock);
    for (const c of held) {
      if (Object.hasOwn(byColor, c.color)) byColor[c.color] = Math.max(0, byColor[c.color] - sign * c.quantity);
    }
    const stock = colors.reduce((sum, c) => sum + (byColor[c] || 0), 0);
    await save(queryInterface, product.id, stock, sign > 0 ? byColor : {});
  }
};

module.exports = {
  up: queryInterface => apply(queryInterface, 1),
  down: queryInterface => apply(queryInterface, -1)
};

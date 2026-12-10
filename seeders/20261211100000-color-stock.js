'use strict';

const { splitEvenly } = require('../src/utils/stock');

const parse = value => (typeof value === 'string' ? JSON.parse(value) : value) || {};

const apply = async (queryInterface, sign) => {
  const [products] = await queryInterface.sequelize.query('SELECT id, colors, sizes, stock, "variantStock" FROM "Products"');
  const [carts] = await queryInterface.sequelize.query(
    'SELECT "productId", color, size, SUM(quantity)::int AS quantity FROM "CartItems" GROUP BY "productId", color, size'
  );
  for (const product of products) {
    const colors = parse(product.colors);
    const sizes = parse(product.sizes);
    const variants = sign > 0 ? splitEvenly(product.stock, colors, sizes) : parse(product.variantStock);
    for (const c of carts.filter(item => item.productId === product.id)) {
      const bySize = variants[colors.length ? c.color : ''];
      if (bySize && Object.hasOwn(bySize, c.size)) bySize[c.size] = Math.max(0, bySize[c.size] - sign * c.quantity);
    }
    const stock = Object.values(variants).flatMap(Object.values).reduce((sum, n) => sum + n, 0);
    await queryInterface.bulkUpdate('Products', { stock, variantStock: JSON.stringify(variants) }, { id: product.id });
  }
};

module.exports = {
  up: queryInterface => apply(queryInterface, 1),
  down: queryInterface => apply(queryInterface, -1)
};

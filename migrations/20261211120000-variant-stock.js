'use strict';

const parse = value => (typeof value === 'string' ? JSON.parse(value) : value);

const splitOver = (total, sizes) =>
  Object.fromEntries(sizes.map((s, i) => [s, Math.floor(total / sizes.length) + (i < total % sizes.length ? 1 : 0)]));

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Products', 'variantStock', {
      type: Sequelize.JSON,
      allowNull: false,
      defaultValue: {}
    });
    const [products] = await queryInterface.sequelize.query('SELECT id, colors, sizes, stock, "colorStock" FROM "Products"');
    for (const p of products) {
      const colors = parse(p.colors) || [];
      const sizes = parse(p.sizes) || [];
      const byColor = parse(p.colorStock) || {};
      const variantStock = colors.length === 0
        ? { '': splitOver(p.stock, sizes) }
        : Object.fromEntries(colors.map(c => [c, splitOver(Number(byColor[c]) || 0, sizes)]));
      const stock = Object.values(variantStock).flatMap(Object.values).reduce((sum, n) => sum + n, 0);
      await queryInterface.bulkUpdate('Products', { variantStock: JSON.stringify(variantStock), stock }, { id: p.id });
    }
    await queryInterface.removeColumn('Products', 'colorStock');
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.addColumn('Products', 'colorStock', {
      type: Sequelize.JSON,
      allowNull: false,
      defaultValue: {}
    });
    const [products] = await queryInterface.sequelize.query('SELECT id, colors, "variantStock" FROM "Products"');
    for (const p of products) {
      const colors = parse(p.colors) || [];
      const variants = parse(p.variantStock) || {};
      const colorStock = Object.fromEntries(colors.map(c =>
        [c, Object.values(variants[c] || {}).reduce((sum, n) => sum + n, 0)]));
      await queryInterface.bulkUpdate('Products', { colorStock: JSON.stringify(colorStock) }, { id: p.id });
    }
    await queryInterface.removeColumn('Products', 'variantStock');
  }
};

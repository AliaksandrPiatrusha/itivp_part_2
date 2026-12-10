'use strict';

const { PALETTE, defaultHex } = require('../src/utils/colorHex');

const parse = value => (typeof value === 'string' ? JSON.parse(value) : value) || [];

module.exports = {
  async up(queryInterface) {
    const [products] = await queryInterface.sequelize.query('SELECT colors FROM "Products"');
    const [existing] = await queryInterface.sequelize.query('SELECT name FROM "Colors"');
    const taken = new Set(existing.map(c => c.name));
    const names = [...new Set([...Object.keys(PALETTE), ...products.flatMap(p => parse(p.colors))])]
      .filter(name => !taken.has(name));
    if (names.length === 0) return;
    const now = new Date();
    await queryInterface.bulkInsert('Colors', names.map(name => ({ name, hex: defaultHex(name), createdAt: now, updatedAt: now })));
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('Colors', null, {});
  }
};

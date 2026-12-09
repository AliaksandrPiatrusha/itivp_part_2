'use strict';
require('dotenv').config();
const bcrypt = require('bcrypt');

const USER_EMAIL = process.env.DEMO_USER_EMAIL || 'user@shop.local';
const USER_PASSWORD = process.env.DEMO_USER_PASSWORD || 'User123!';

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert('Users', [
      {
        email: USER_EMAIL,
        passwordHash: await bcrypt.hash(USER_PASSWORD, 10),
        role: 'user',
        createdAt: now,
        updatedAt: now
      }
    ], { ignoreDuplicates: true });
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('Users', { email: USER_EMAIL }, {});
  }
};

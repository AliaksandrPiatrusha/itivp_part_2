'use strict';

const OLD_INDEX = 'cart_items_user_id_product_id_size_unique';
const NEW_INDEX = 'cart_items_user_product_size_color_unique';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      for (const table of ['CartItems', 'OrderItems']) {
        await queryInterface.addColumn(table, 'color', {
          type: Sequelize.STRING,
          allowNull: false,
          defaultValue: ''
        }, { transaction });
        await queryInterface.sequelize.query(
          `UPDATE "${table}" AS i SET color = COALESCE(p.colors->>0, '') FROM "Products" AS p WHERE p.id = i."productId"`,
          { transaction }
        );
      }
      await queryInterface.removeIndex('CartItems', OLD_INDEX, { transaction });
      await queryInterface.addIndex('CartItems', ['userId', 'productId', 'size', 'color'], {
        unique: true,
        name: NEW_INDEX,
        transaction
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.removeIndex('CartItems', NEW_INDEX, { transaction });
      await queryInterface.sequelize.query(
        `DELETE FROM "CartItems" a USING "CartItems" b
         WHERE a.id > b.id AND a."userId" = b."userId" AND a."productId" = b."productId" AND a.size = b.size`,
        { transaction }
      );
      await queryInterface.addIndex('CartItems', ['userId', 'productId', 'size'], {
        unique: true,
        name: OLD_INDEX,
        transaction
      });
      await queryInterface.removeColumn('CartItems', 'color', { transaction });
      await queryInterface.removeColumn('OrderItems', 'color', { transaction });
    });
  }
};

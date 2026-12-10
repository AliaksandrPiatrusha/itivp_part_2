'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn('Products', 'colors', {
        type: Sequelize.JSON,
        allowNull: false,
        defaultValue: []
      }, { transaction });
      await queryInterface.addColumn('Products', 'description', {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: ''
      }, { transaction });
      await queryInterface.sequelize.query(
        `UPDATE "Products" SET colors = CASE WHEN color IS NULL OR color = '' THEN '[]'::json ELSE json_build_array(color) END`,
        { transaction }
      );
      await queryInterface.removeColumn('Products', 'color', { transaction });
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn('Products', 'color', {
        type: Sequelize.STRING,
        defaultValue: ''
      }, { transaction });
      await queryInterface.sequelize.query(
        `UPDATE "Products" SET color = COALESCE(colors->>0, '')`,
        { transaction }
      );
      await queryInterface.removeColumn('Products', 'description', { transaction });
      await queryInterface.removeColumn('Products', 'colors', { transaction });
    });
  }
};

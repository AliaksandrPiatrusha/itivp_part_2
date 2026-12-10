'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Products', 'colorStock', {
      type: Sequelize.JSON,
      allowNull: false,
      defaultValue: {}
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Products', 'colorStock');
  }
};

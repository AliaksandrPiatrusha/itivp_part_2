'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Products', 'colorImages', {
      type: Sequelize.JSON,
      allowNull: false,
      defaultValue: {}
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Products', 'colorImages');
  }
};

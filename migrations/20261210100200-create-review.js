'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Reviews', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      productId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Products', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      rating: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      comment: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: ''
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });
    await queryInterface.addIndex('Reviews', ['userId', 'productId'], {
      unique: true,
      name: 'reviews_user_id_product_id_unique'
    });
    await queryInterface.addIndex('Reviews', ['productId'], { name: 'reviews_product_id' });
    await queryInterface.sequelize.query(
      'ALTER TABLE "Reviews" ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5)'
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Reviews');
  }
};

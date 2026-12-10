'use strict';
const { Model } = require('sequelize');
const { normalizeStock } = require('../../utils/stock');

module.exports = (sequelize, DataTypes) => {
  class Product extends Model {
    static associate(models) {
      Product.hasMany(models.CartItem, { foreignKey: 'productId', as: 'cartItems' });
      Product.hasMany(models.OrderItem, { foreignKey: 'productId', as: 'orderItems' });
      Product.hasMany(models.Review, { foreignKey: 'productId', as: 'reviews', onDelete: 'CASCADE' });
      Product.hasMany(models.Favorite, { foreignKey: 'productId', as: 'favorites', onDelete: 'CASCADE' });
    }
  }
  Product.init({
    title: { type: DataTypes.STRING, allowNull: false },
    category: { type: DataTypes.STRING, allowNull: false },
    sizes: { type: DataTypes.JSON, allowNull: false },
    colors: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    description: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
    imageUrl: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
    colorImages: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      get() {
        const raw = this.getDataValue('price');
        return raw === null ? null : Number(raw);
      }
    },
    stock: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    variantStock: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
    discountPercent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  }, {
    sequelize,
    modelName: 'Product',
    hooks: {
      beforeCreate: product => {
        product.set(normalizeStock(product.get({ plain: true })));
      }
    }
  });
  return Product;
};

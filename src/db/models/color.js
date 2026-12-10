'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Color extends Model {}
  Color.init({
    name: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    hex: { type: DataTypes.STRING(7), allowNull: false }
  }, {
    sequelize,
    modelName: 'Color'
  });
  return Color;
};

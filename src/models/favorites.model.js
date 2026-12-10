const { Favorite } = require('../db/models');
const products = require('./products.model');

const findProducts = async userId => {
  const favorites = await Favorite.findAll({ where: { userId }, order: [['createdAt', 'DESC'], ['id', 'DESC']] });
  const items = await products.findByIds(favorites.map(f => f.productId));
  const byId = new Map(items.map(p => [p.id, p]));
  return favorites.map(f => byId.get(f.productId)).filter(Boolean);
};

const add = async (userId, productId) => {
  const [, created] = await Favorite.findOrCreate({ where: { userId, productId } });
  return created;
};

const remove = (userId, productId) => Favorite.destroy({ where: { userId, productId } });

module.exports = { findProducts, add, remove };

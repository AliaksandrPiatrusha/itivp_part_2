const products = require('../models/products.model');
const notifier = require('./notifier');

const announceStock = ids => {
  const unique = [...new Set(ids)].filter(Boolean);
  if (unique.length === 0) return Promise.resolve();
  return products.findStocks(unique)
    .then(stocks => notifier.toAll('products:stock', stocks))
    .catch(err => console.error('Не удалось разослать остатки:', err.message));
};

module.exports = { announceStock };

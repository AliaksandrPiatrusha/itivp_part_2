const stats = require('../models/stats.model');
const ApiError = require('../utils/ApiError');

const summary = async (req, res) => {
  const days = req.query.days === undefined ? 30 : Number(req.query.days);
  if (!stats.PERIODS.includes(days)) {
    throw ApiError.badRequest(`Параметр days должен быть одним из: ${stats.PERIODS.join(', ')}`);
  }
  res.json({ data: await stats.summary({ days }) });
};

module.exports = { summary };
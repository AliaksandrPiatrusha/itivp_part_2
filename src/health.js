const { sequelize } = require('./db/models');
const { isConnected } = require('./mongo/connection');

// GET /health — проверка состояния для Docker HEALTHCHECK и мониторинга.
// 200, если работает основная БД (PostgreSQL); 503 — если нет.
// MongoDB (чат, /api/mongo) не обязательна: её состояние только сообщается.
const health = async (req, res) => {
  const postgres = await sequelize.authenticate().then(() => 'up', () => 'down');
  let mongo = 'disabled';
  if (process.env.MONGO_URI) mongo = isConnected() ? 'up' : 'down';

  const ok = postgres === 'up';
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'error',
    postgres,
    mongo,
    uptime: Math.round(process.uptime())
  });
};

module.exports = health;

require('dotenv').config();

if (!process.env.JWT_SECRET) {
  console.error('Не задана переменная окружения JWT_SECRET (см. .env.example)');
  process.exit(1);
}

const http = require('http');
const app = require('./src/app');
const { sequelize } = require('./src/db/models');
const { mongoose, connectMongo } = require('./src/mongo/connection');
const { createSocketServer } = require('./src/realtime/socket');

const PORT = process.env.PORT || 3000;
const MONGO_RETRY_MS = 5000;

const server = http.createServer(app);
const io = createSocketServer(server);

// MongoDB может стартовать позже сервера (Docker, перезапуск контейнера),
// поэтому при неудаче подключение повторяется, пока не получится.
let mongoRetryTimer = null;
const startMongo = uri => {
  connectMongo(uri)
    .then(() => console.log('MongoDB connected'))
    .catch(err => {
      console.error(`MongoDB connection error: ${err.message}. Повтор через ${MONGO_RETRY_MS / 1000} с`);
      mongoRetryTimer = setTimeout(() => startMongo(uri), MONGO_RETRY_MS);
    });
};

if (process.env.MONGO_URI) {
  startMongo(process.env.MONGO_URI);
} else {
  console.warn('MONGO_URI не задана: маршруты /api/mongo/* будут возвращать 503');
}

sequelize.authenticate()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT} (REST + Socket.IO)`);
    });
  })
  .catch(err => {
    console.error('Не удалось подключиться к базе данных:', err.message);
    process.exit(1);
  });

// docker stop посылает SIGTERM: закрываем соединения и выходим без ожидания SIGKILL
const shutdown = signal => {
  console.log(`${signal}: остановка сервера`);
  clearTimeout(mongoRetryTimer);
  setTimeout(() => process.exit(1), 10000).unref();
  io.close(() => {
    Promise.allSettled([sequelize.close(), mongoose.disconnect()])
      .finally(() => process.exit(0));
  });
};

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

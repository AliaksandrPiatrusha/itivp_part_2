process.env.NODE_ENV = 'test';
process.env.DOTENV_CONFIG_QUIET = 'true';
process.env.TEST_DATABASE_URL = process.env.TEST_DATABASE_URL
  || 'postgres://test:test@127.0.0.1:5433/clothing_store_test';
process.env.TEST_MONGO_URI = process.env.TEST_MONGO_URI
  || 'mongodb://127.0.0.1:27018/clothing_store_test';
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'test-only-jwt-secret';
process.env.JWT_EXPIRES_IN = '1h';
process.env.MONGO_URI = '';
process.env.CORS_ORIGIN = '';

const requireTestName = (name, url) => {
  if (!/test/i.test(name)) {
    throw new Error(`Тесты очищают базу данных, поэтому её имя должно содержать «test». Сейчас: ${url}`);
  }
};

requireTestName(new URL(process.env.TEST_DATABASE_URL).pathname.slice(1), 'TEST_DATABASE_URL');
requireTestName(new URL(process.env.TEST_MONGO_URI).pathname.slice(1), 'TEST_MONGO_URI');

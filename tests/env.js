process.env.NODE_ENV = 'test';
process.env.DOTENV_CONFIG_QUIET = 'true';
process.env.TEST_DATABASE_URL = process.env.TEST_DATABASE_URL
  || 'postgres://test:test@127.0.0.1:5433/clothing_store_test';
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'test-only-jwt-secret';
process.env.JWT_EXPIRES_IN = '1h';
delete process.env.MONGO_URI;

const dbName = new URL(process.env.TEST_DATABASE_URL).pathname.slice(1);
if (!/test/i.test(dbName)) {
  throw new Error(`Тесты очищают базу данных, поэтому её имя должно содержать «test». Сейчас: ${dbName}`);
}

const jwt = require('jsonwebtoken');
const { api, resetDb, createUser, login, bearer, sequelize } = require('./helpers');

let user;
let token;

beforeAll(async () => {
  await resetDb();
  user = await createUser({ email: 'jwt@test.local' });
  token = await login('jwt@test.local');
});

afterAll(() => sequelize.close());

describe('Защищённый маршрут GET /api/profile', () => {
  test('с действующим токеном возвращает профиль', async () => {
    const res = await api().get('/api/profile').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: user.id, email: 'jwt@test.local' });
  });

  test('без токена возвращает 401', async () => {
    const res = await api().get('/api/profile');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/Требуется авторизация/);
  });

  test('с неверной схемой авторизации возвращает 401', async () => {
    const res = await api().get('/api/profile').set('Authorization', `Basic ${token}`);
    expect(res.status).toBe(401);
  });

  test('с испорченным токеном возвращает 401', async () => {
    const res = await api().get('/api/profile').set(bearer(`${token}x`));
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Недействительный токен');
  });

  test('с токеном, подписанным другим ключом, возвращает 401', async () => {
    const forged = jwt.sign({ id: user.id, email: user.email, role: 'admin' }, 'another-secret');
    const res = await api().get('/api/profile').set(bearer(forged));
    expect(res.status).toBe(401);
  });

  test('с истёкшим токеном возвращает 401 и сообщение об истечении срока', async () => {
    const expired = jwt.sign(
      { id: user.id, email: user.email, role: 'user', exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET
    );
    const res = await api().get('/api/profile').set(bearer(expired));
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Срок действия токена истёк');
  });

  test('с токеном алгоритма none возвращает 401', async () => {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ id: user.id, role: 'admin' })}.`;
    const res = await api().get('/api/profile').set(bearer(unsigned));
    expect(res.status).toBe(401);
  });
});

describe('Прочие маршруты', () => {
  test('неизвестный маршрут возвращает 404 в едином формате', async () => {
    const res = await api().get('/api/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ status: 404, message: expect.any(String) });
  });

  test('ответы содержат заголовки helmet', async () => {
    const res = await api().get('/api/products');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('MongoDB-маршруты без подключения отвечают 503', async () => {
    const res = await api().get('/api/mongo/products');
    expect(res.status).toBe(503);
  });
});

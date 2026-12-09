const { api, connectTestMongo, closeAll, sequelize } = require('./helpers');

afterAll(closeAll);

describe('Служебные маршруты', () => {
  test('GET / описывает API', async () => {
    const res = await api().get('/');
    expect(res.status).toBe(200);
    expect(res.body.endpoints).toContain('/api/products');
    expect(res.body.mongoEndpoints).toContain('/api/mongo/products');
  });

  test('GET /health без MONGO_URI: PostgreSQL up, MongoDB disabled', async () => {
    const res = await api().get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', postgres: 'up', mongo: 'disabled', uptime: expect.any(Number) });
  });

  test('GET /health с MONGO_URI, но без подключения: MongoDB down', async () => {
    process.env.MONGO_URI = process.env.TEST_MONGO_URI;
    const res = await api().get('/health');
    expect(res.body.mongo).toBe('down');
  });

  test('GET /health с подключённой MongoDB: MongoDB up', async () => {
    await connectTestMongo();
    const res = await api().get('/health');
    expect(res.body).toMatchObject({ status: 'ok', postgres: 'up', mongo: 'up' });
    process.env.MONGO_URI = '';
  });

  test('GET /health при недоступном PostgreSQL отвечает 503', async () => {
    const spy = jest.spyOn(sequelize, 'authenticate').mockRejectedValueOnce(new Error('down'));
    const res = await api().get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'error', postgres: 'down' });
    spy.mockRestore();
  });
});

describe('CORS', () => {
  test('разрешает запросы с localhost', async () => {
    const res = await api().get('/api/products').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  test('не разрешает чужие источники', async () => {
    const res = await api().get('/api/products').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('отвечает на preflight с методами и заголовком Authorization', async () => {
    const res = await api().options('/api/products').set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'DELETE').set('Access-Control-Request-Headers', 'Authorization');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toContain('DELETE');
    expect(res.headers['access-control-allow-headers']).toContain('Authorization');
  });
});

const { api, resetDb, createUser, sequelize } = require('./helpers');

beforeAll(resetDb);
afterAll(() => sequelize.close());

describe('Регистрация POST /api/auth/register', () => {
  test('создаёт пользователя с ролью user и не возвращает хеш пароля', async () => {
    const res = await api().post('/api/auth/register').send({ email: 'New@Test.Local', password: 'secret12' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: 'new@test.local', role: 'user' });
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  test('игнорирует попытку назначить себе роль admin', async () => {
    const res = await api().post('/api/auth/register').send({ email: 'hacker@test.local', password: 'secret12', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('user');
  });

  test('возвращает 409 при повторной регистрации', async () => {
    const res = await api().post('/api/auth/register').send({ email: 'new@test.local', password: 'secret12' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ status: 409 });
  });

  test.each([
    ['пустые поля', { email: '', password: '' }],
    ['неверный email', { email: 'not-an-email', password: 'secret12' }],
    ['короткий пароль', { email: 'short@test.local', password: '123' }],
    ['пароль длиннее 72 байт', { email: 'long@test.local', password: 'x'.repeat(73) }],
    ['email длиннее 254 символов', { email: `${'a'.repeat(250)}@test.local`, password: 'secret12' }]
  ])('возвращает 400: %s', async (_, body) => {
    const res = await api().post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toEqual(expect.any(String));
  });

  test('возвращает 400 на некорректный JSON', async () => {
    const res = await api().post('/api/auth/register').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
  });
});

describe('Вход POST /api/auth/login', () => {
  beforeAll(() => createUser({ email: 'login@test.local', password: 'secret12' }));

  test('возвращает JWT и данные пользователя', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'login@test.local', password: 'secret12' });
    expect(res.status).toBe(200);
    expect(res.body.data.token.split('.')).toHaveLength(3);
    expect(res.body.data).toMatchObject({ tokenType: 'Bearer', user: { email: 'login@test.local', role: 'user' } });
  });

  test('возвращает 401 при неверном пароле', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'login@test.local', password: 'wrong-pass' });
    expect(res.status).toBe(401);
  });

  test('возвращает тот же 401 для несуществующего email', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'nobody@test.local', password: 'secret12' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Неверный email или пароль');
  });
});

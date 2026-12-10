const { api, resetDb, setupUsers, bearer, sequelize } = require('./helpers');

let tokens;

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
});

afterAll(() => sequelize.close());

const admin = () => bearer(tokens.adminToken);

describe('Цвета', () => {
  let mint;

  test('POST создаёт цвет, имя приводится к нижнему регистру', async () => {
    const res = await api().post('/api/colors').set(admin()).send({ name: ' Мятный ', hex: '#9FE2BF' });
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/colors/${res.body.data.id}`);
    expect(res.body.data).toMatchObject({ name: 'мятный', hex: '#9fe2bf', productsCount: 0 });
    mint = res.body.data;
  });

  test('GET список и GET по id доступны всем', async () => {
    const list = await api().get('/api/colors');
    expect(list.status).toBe(200);
    expect(list.body.data.map(c => c.name)).toEqual(['мятный']);
    const one = await api().get(`/api/colors/${mint.id}`);
    expect(one.body.data).toMatchObject({ id: mint.id, name: 'мятный' });
    expect((await api().get('/api/colors/9999')).status).toBe(404);
    expect((await api().get('/api/colors/abc')).status).toBe(400);
  });

  test.each([
    ['без имени', { hex: '#000000' }],
    ['без hex', { name: 'серый' }],
    ['пустое имя', { name: '  ', hex: '#000000' }],
    ['имя длиннее 30 символов', { name: 'x'.repeat(31), hex: '#000000' }],
    ['hex не #rrggbb', { name: 'серый', hex: 'red' }],
    ['короткий hex', { name: 'серый', hex: '#fff' }]
  ])('POST: %s → 400', async (_, body) => {
    expect((await api().post('/api/colors').set(admin()).send(body)).status).toBe(400);
  });

  test('дубликат имени → 409', async () => {
    const res = await api().post('/api/colors').set(admin()).send({ name: 'МЯТНЫЙ', hex: '#000000' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Цвет «мятный» уже есть в справочнике');
  });

  test('без токена 401, обычному пользователю 403', async () => {
    expect((await api().post('/api/colors').send({ name: 'a', hex: '#000000' })).status).toBe(401);
    expect((await api().post('/api/colors').set(bearer(tokens.userToken)).send({ name: 'a', hex: '#000000' })).status).toBe(403);
  });

  test('изменять и удалять цвета отдельно нельзя — только через товар', async () => {
    expect((await api().put(`/api/colors/${mint.id}`).set(admin()).send({ name: 'x', hex: '#000000' })).status).toBe(404);
    expect((await api().delete(`/api/colors/${mint.id}`).set(admin())).status).toBe(404);
  });

  test('товар с новым цветом добавляет его в список, счётчик товаров растёт', async () => {
    const res = await api().post('/api/products').set(admin()).send({
      title: 'Поло', category: 'polo', sizes: ['M'], colors: ['мятный', 'коралловый'], price: 20,
      variantStock: { 'мятный': { M: 2 }, 'коралловый': { M: 1 } }
    });
    expect(res.status).toBe(201);
    const list = (await api().get('/api/colors')).body.data;
    expect(list.map(c => [c.name, c.productsCount])).toEqual([['мятный', 1], ['коралловый', 1]]);
    expect(list[1].hex).toMatch(/^#[0-9a-f]{6}$/);
  });
});

const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');
const { Color, Product } = require('../src/db/models');

let tokens;

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
});

afterAll(() => sequelize.close());

const admin = () => bearer(tokens.adminToken);

describe('Цвета: CRUD', () => {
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
    for (const req of [
      api().post('/api/colors').set(bearer(tokens.userToken)).send({ name: 'a', hex: '#000000' }),
      api().put(`/api/colors/${mint.id}`).set(bearer(tokens.userToken)).send({ name: 'a', hex: '#000000' }),
      api().delete(`/api/colors/${mint.id}`).set(bearer(tokens.userToken))
    ]) {
      expect((await req).status).toBe(403);
    }
  });

  test('товар с новым цветом добавляет его в справочник', async () => {
    const res = await api().post('/api/products').set(admin()).send({
      title: 'Поло', category: 'polo', sizes: ['M'], colors: ['мятный', 'коралловый'], price: 20,
      variantStock: { 'мятный': { M: 2 }, 'коралловый': { M: 1 } }
    });
    expect(res.status).toBe(201);
    const list = (await api().get('/api/colors')).body.data;
    expect(list.map(c => [c.name, c.productsCount])).toEqual([['мятный', 1], ['коралловый', 1]]);
    expect(list[1].hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  test('PUT меняет оттенок и переименовывает цвет во всех товарах и корзинах', async () => {
    const polo = await Product.findOne({ where: { title: 'Поло' } });
    await polo.update({ colorImages: { 'мятный': '/products/polo-classic.jpg' } });
    await api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: polo.id, size: 'M', color: 'мятный', quantity: 1 });

    const res = await api().put(`/api/colors/${mint.id}`).set(admin()).send({ name: 'Ментоловый', hex: '#AAF0D1' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: mint.id, name: 'ментоловый', hex: '#aaf0d1', productsCount: 1 });

    const product = (await api().get(`/api/products/${polo.id}`)).body.data;
    expect(product.colors).toEqual(['ментоловый', 'коралловый']);
    expect(product.colorImages).toEqual({ 'ментоловый': '/products/polo-classic.jpg' });
    expect(product.variantStock).toEqual({ 'ментоловый': { M: 1 }, 'коралловый': { M: 1 } });
    const cart = await api().get('/api/cart').set(bearer(tokens.userToken));
    expect(cart.body.data.items[0]).toMatchObject({ color: 'ментоловый', stock: 1 });
  });

  test('PUT: занятое имя → 409, несуществующий цвет → 404, только hex — без переименования', async () => {
    const coral = (await Color.findOne({ where: { name: 'коралловый' } })).id;
    expect((await api().put(`/api/colors/${coral}`).set(admin()).send({ name: 'ментоловый', hex: '#000000' })).status).toBe(409);
    expect((await api().put('/api/colors/9999').set(admin()).send({ name: 'x', hex: '#000000' })).status).toBe(404);
    const res = await api().put(`/api/colors/${coral}`).set(admin()).send({ name: 'коралловый', hex: '#ff7f50' });
    expect(res.body.data).toMatchObject({ name: 'коралловый', hex: '#ff7f50' });
  });

  test('PUT: если у товара уже есть цвет с новым именем — 409, ничего не меняется', async () => {
    const shirt = await createProduct({ title: 'Рубашка', colors: ['ментоловый', 'лимонный'] });
    const lemon = await Color.create({ name: 'лимонный', hex: '#fff44f' });
    const res = await api().put(`/api/colors/${lemon.id}`).set(admin()).send({ name: 'ментоловый', hex: '#fff44f' });
    expect(res.status).toBe(409);
    await shirt.reload();
    expect(shirt.colors).toEqual(['ментоловый', 'лимонный']);
    await shirt.destroy();
    await lemon.destroy();
  });

  test('DELETE цвета, который есть в товарах, → 409 со списком товаров', async () => {
    const res = await api().delete(`/api/colors/${mint.id}`).set(admin());
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual([expect.objectContaining({ title: 'Поло' })]);
  });

  test('DELETE свободного цвета → 204, повторно → 404', async () => {
    const sand = (await api().post('/api/colors').set(admin()).send({ name: 'песочный', hex: '#c2b280' })).body.data;
    expect((await api().delete(`/api/colors/${sand.id}`).set(admin())).status).toBe(204);
    expect((await api().delete(`/api/colors/${sand.id}`).set(admin())).status).toBe(404);
  });
});

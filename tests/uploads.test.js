const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mybasket-uploads-'));

const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 2)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(64, 3)]);

let tokens;

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
});

afterAll(async () => {
  fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
  await sequelize.close();
});

const upload = (body, type, token = tokens.adminToken) =>
  api().post('/api/uploads').set(bearer(token)).set('Content-Type', type).send(body);

describe('Загрузка фото администратором', () => {
  test.each([
    ['JPEG', JPEG, 'image/jpeg', 'jpg'],
    ['PNG', PNG, 'image/png', 'png'],
    ['WebP', WEBP, 'image/webp', 'webp']
  ])('POST /api/uploads принимает %s и сохраняет файл', async (_, body, type, ext) => {
    const res = await upload(body, type);
    expect(res.status).toBe(201);
    expect(res.body.data.url).toMatch(new RegExp(`^/api/uploads/[\\w-]+\\.${ext}$`));
    expect(res.body.data.size).toBe(body.length);
    expect(res.headers.location).toBe(res.body.data.url);
    const saved = path.join(process.env.UPLOAD_DIR, path.basename(res.body.data.url));
    expect(fs.readFileSync(saved).equals(body)).toBe(true);
  });

  test('GET /api/uploads/:name отдаёт загруженный файл без авторизации', async () => {
    const { body } = await upload(JPEG, 'image/jpeg');
    const res = await api().get(body.data.url).buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', c => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.body.equals(JPEG)).toBe(true);
  });

  test('без токена — 401, обычному пользователю — 403', async () => {
    expect((await api().post('/api/uploads').set('Content-Type', 'image/jpeg').send(JPEG)).status).toBe(401);
    expect((await upload(JPEG, 'image/jpeg', tokens.userToken)).status).toBe(403);
  });

  test('неподдерживаемый Content-Type — 415', async () => {
    const res = await upload(Buffer.from('GIF89a'), 'image/gif');
    expect(res.status).toBe(415);
    expect(res.body.error.message).toMatch(/JPEG, PNG или WebP/);
  });

  test('содержимое не изображение, хотя тип image/jpeg — 415', async () => {
    const res = await upload(Buffer.from('<script>alert(1)</script>'), 'image/jpeg');
    expect(res.status).toBe(415);
    expect(fs.readdirSync(process.env.UPLOAD_DIR).every(f => !f.endsWith('.html'))).toBe(true);
  });

  test('файл больше 5 МБ — 413', async () => {
    const big = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await upload(big, 'image/jpeg');
    expect(res.status).toBe(413);
    expect(res.body.error.message).toMatch(/5 МБ/);
  });

  test('несуществующий или недопустимый файл — 404', async () => {
    expect((await api().get('/api/uploads/missing.jpg')).status).toBe(404);
    expect((await api().get('/api/uploads/..%2F..%2Fpackage.json')).status).toBe(404);
    expect((await api().get('/api/uploads/file.html')).status).toBe(404);
  });
});

describe('Фото по цветам (colorImages)', () => {
  const base = {
    title: 'Худи цветное',
    category: 'hoodies',
    sizes: ['M'],
    colors: ['серый', 'чёрный', 'хаки'],
    imageUrl: '/products/hoodie-basic.jpg',
    price: 50,
    stock: 5
  };
  const admin = () => bearer(tokens.adminToken);

  test('товар сохраняет фото для цветов, пустые значения отбрасываются', async () => {
    const res = await api().post('/api/products').set(admin()).send({
      ...base,
      colorImages: { 'Чёрный': '/api/uploads/abc.jpg', 'хаки': '' }
    });
    expect(res.status).toBe(201);
    expect(res.body.data.colorImages).toEqual({ 'чёрный': '/api/uploads/abc.jpg' });
    const got = await api().get(`/api/products/${res.body.data.id}`);
    expect(got.body.data.colorImages).toEqual({ 'чёрный': '/api/uploads/abc.jpg' });
  });

  test('без colorImages — пустой объект', async () => {
    const res = await api().post('/api/products').set(admin()).send({ ...base, title: 'Без фото по цветам' });
    expect(res.status).toBe(201);
    expect(res.body.data.colorImages).toEqual({});
  });

  test.each([
    [['/a.jpg'], /объектом/],
    [{ 'красный': '/a.jpg' }, /красный/],
    [{ 'чёрный': 'javascript:alert(1)' }, /colorImages\.чёрный/],
    [{ 'чёрный': 5 }, /colorImages\.чёрный/]
  ])('некорректное colorImages %j — 400', async (colorImages, message) => {
    const res = await api().post('/api/products').set(admin()).send({ ...base, colorImages });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(message);
  });

  test('корзина отдаёт colorImages, заказ — фото выбранного цвета', async () => {
    const product = await createProduct({
      title: 'Свитшот',
      colors: ['зелёный', 'бордовый'],
      sizes: ['M'],
      stock: 5,
      imageUrl: '/products/sweatshirt-college.jpg',
      colorImages: { 'бордовый': '/products/sweatshirt-college--burgundy.jpg' }
    });
    const user = bearer(tokens.userToken);
    await api().post('/api/cart/items').set(user).send({ productId: product.id, size: 'M', color: 'бордовый', quantity: 1 });
    await api().post('/api/cart/items').set(user).send({ productId: product.id, size: 'M', color: 'зелёный', quantity: 1 });

    const cart = await api().get('/api/cart').set(user);
    expect(cart.body.data.items[0]).toMatchObject({
      imageUrl: '/products/sweatshirt-college.jpg',
      colorImages: { 'бордовый': '/products/sweatshirt-college--burgundy.jpg' }
    });

    const order = await api().post('/api/orders').set(user)
      .send({ customer: { name: 'Иван', address: 'г. Минск, ул. Платонова, 39' } });
    expect(order.status).toBe(201);
    const byColor = Object.fromEntries(order.body.data.items.map(i => [i.color, i.imageUrl]));
    expect(byColor).toEqual({
      'бордовый': '/products/sweatshirt-college--burgundy.jpg',
      'зелёный': '/products/sweatshirt-college.jpg'
    });
  });
});

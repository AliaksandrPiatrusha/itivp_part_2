const { api, resetDb, setupUsers, createProduct, bearer, sequelize } = require('./helpers');

let tokens;
let product;

const customer = { name: 'Иван Петров', address: 'г. Минск, ул. Платонова, 39' };

beforeAll(async () => {
  await resetDb();
  tokens = await setupUsers();
  product = await createProduct({ title: 'Худи Basic', colors: ['серый', 'чёрный'], sizes: ['M', 'L'], stock: 10 });
});

afterAll(() => sequelize.close());

const add = body => api().post('/api/cart/items').set(bearer(tokens.userToken)).send({ productId: product.id, size: 'M', quantity: 1, ...body });

describe('Корзина: выбор цвета', () => {
  test('без цвета у товара с цветами — 400 со списком цветов', async () => {
    const res = await add({});
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(['серый', 'чёрный']);
  });

  test('недоступный цвет — 400', async () => {
    expect((await add({ color: 'красный' })).status).toBe(400);
  });

  test('один товар и размер в двух цветах — две позиции', async () => {
    const grey = await add({ color: 'Серый' });
    expect(grey.status).toBe(201);
    expect(grey.body.data.item).toMatchObject({ color: 'серый', colors: ['серый', 'чёрный'] });
    const black = await add({ color: 'чёрный', quantity: 2 });
    expect(black.body.data.items).toHaveLength(2);
    const again = await add({ color: 'чёрный' });
    expect(again.body.data.items.find(i => i.color === 'чёрный').quantity).toBe(3);
  });

  test('PUT меняет цвет; совпадение с другой позицией — 409', async () => {
    const cart = await api().get('/api/cart').set(bearer(tokens.userToken));
    const grey = cart.body.data.items.find(i => i.color === 'серый');
    const conflict = await api().put(`/api/cart/items/${grey.id}`).set(bearer(tokens.userToken)).send({ color: 'чёрный' });
    expect(conflict.status).toBe(409);
    const badColor = await api().put(`/api/cart/items/${grey.id}`).set(bearer(tokens.userToken)).send({ color: 'зелёный' });
    expect(badColor.status).toBe(400);
    const moved = await api().put(`/api/cart/items/${grey.id}`).set(bearer(tokens.userToken)).send({ size: 'L', color: 'чёрный' });
    expect(moved.status).toBe(200);
    expect(moved.body.data.item).toMatchObject({ size: 'L', color: 'чёрный' });
  });

  test('цвет попадает в заказ', async () => {
    const res = await api().post('/api/orders').set(bearer(tokens.userToken)).send({ customer });
    expect(res.status).toBe(201);
    expect(res.body.data.items.map(i => `${i.size}/${i.color}`).sort()).toEqual(['L/чёрный', 'M/чёрный']);
    expect(res.body.data.items.every(i => i.category === product.category)).toBe(true);
    const fetched = await api().get(`/api/orders/${res.body.data.id}`).set(bearer(tokens.userToken));
    expect(fetched.body.data.items[0].category).toBe(product.category);
  });
});

describe('Корзина: остаток по цвету и размеру', () => {
  let jacket;
  const addJacket = (body, token = tokens.userToken) => api().post('/api/cart/items').set(bearer(token))
    .send({ productId: jacket.id, size: 'M', quantity: 1, ...body });

  beforeAll(async () => {
    jacket = await createProduct({
      title: 'Куртка',
      colors: ['синий', 'жёлтый'],
      sizes: ['M', 'L'],
      variantStock: { 'синий': { M: 3, L: 0 }, 'жёлтый': { M: 1, L: 2 } }
    });
  });

  test('у каждого цвета и размера свой остаток', async () => {
    const res = await api().get(`/api/products/${jacket.id}`);
    expect(res.body.data).toMatchObject({ stock: 6, variantStock: { 'синий': { M: 3, L: 0 }, 'жёлтый': { M: 1, L: 2 } } });
    const tooMany = await addJacket({ color: 'жёлтый', quantity: 2 });
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.message).toBe('Доступно только 1 шт. цвета «жёлтый» размера M');
    const noSize = await addJacket({ color: 'синий', size: 'L' });
    expect(noSize.body.error.message).toBe('Товара цвета «синий» размера L нет на складе');
    expect((await addJacket({ color: 'жёлтый', size: 'L', quantity: 2 })).status).toBe(201);
    expect((await addJacket({ color: 'синий', quantity: 3 })).status).toBe(201);
  });

  test('вариант, разобранный в корзины, другому покупателю недоступен', async () => {
    const res = await addJacket({ color: 'синий' }, tokens.otherToken);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Товара цвета «синий» размера M нет на складе');
    expect((await addJacket({ color: 'жёлтый' }, tokens.otherToken)).status).toBe(201);
  });

  test('количество, цвет и размер в PUT проверяют остаток нового варианта и переносят бронь', async () => {
    const cart = await api().get('/api/cart').set(bearer(tokens.userToken));
    const blue = cart.body.data.items.find(i => i.productId === jacket.id && i.color === 'синий');
    const yellowL = cart.body.data.items.find(i => i.productId === jacket.id && i.color === 'жёлтый');
    expect(blue).toMatchObject({ size: 'M', quantity: 3, stock: 0 });

    expect((await api().put(`/api/cart/items/${blue.id}`).set(bearer(tokens.userToken)).send({ quantity: 4 })).status).toBe(409);
    expect((await api().put(`/api/cart/items/${blue.id}`).set(bearer(tokens.userToken)).send({ size: 'L' })).status).toBe(409);

    const less = await api().put(`/api/cart/items/${blue.id}`).set(bearer(tokens.userToken)).send({ quantity: 1 });
    expect(less.body.data.item).toMatchObject({ quantity: 1, stock: 2 });

    await api().delete(`/api/cart/items/${yellowL.id}`).set(bearer(tokens.userToken));
    await api().delete('/api/cart').set(bearer(tokens.otherToken));
    const moved = await api().put(`/api/cart/items/${blue.id}`).set(bearer(tokens.userToken)).send({ color: 'жёлтый', size: 'L' });
    expect(moved.status).toBe(200);
    const after = await api().get(`/api/products/${jacket.id}`);
    expect(after.body.data.variantStock).toEqual({ 'синий': { M: 3, L: 0 }, 'жёлтый': { M: 1, L: 1 } });
    expect(after.body.data.stock).toBe(5);
  });
});
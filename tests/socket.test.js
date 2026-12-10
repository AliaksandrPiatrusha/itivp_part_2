const jwt = require('jsonwebtoken');
const {
  api, resetDb, setupUsers, createProduct, bearer, connectTestMongo, closeAll,
  startServer, waitFor, expectNoEvent, emitAck
} = require('./helpers');
const Message = require('../src/mongo/models/Message');

let ctx;
let server;

beforeAll(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  await resetDb();
  ctx = await setupUsers();
  await connectTestMongo();
  server = await startServer();
});

afterAll(async () => {
  await server.stop();
  await closeAll();
});

describe('Socket.IO: аутентификация', () => {
  test('без токена соединение отклоняется', async () => {
    await expect(server.connect()).rejects.toThrow('unauthorized');
  });

  test('с поддельным токеном соединение отклоняется', async () => {
    const forged = jwt.sign({ id: 1, role: 'admin' }, 'wrong-secret');
    await expect(server.connect(forged)).rejects.toThrow('unauthorized');
  });

  test('с истёкшим токеном соединение отклоняется', async () => {
    const expired = jwt.sign({ id: 1, role: 'user', exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET);
    await expect(server.connect(expired)).rejects.toThrow('unauthorized');
  });
});

describe('Socket.IO: присутствие', () => {
  test('список онлайн, подключение и отключение пользователей', async () => {
    const admin = await server.connect(ctx.adminToken);
    const joined = waitFor(admin, 'presence:joined', u => u.id === ctx.user.id);
    let list;
    const user = await server.connect(ctx.userToken, socket => {
      list = waitFor(socket, 'presence:list');
    });
    expect(await joined).toMatchObject({ email: 'user@test.local', role: 'user' });
    expect((await list).map(u => u.email).sort()).toEqual(['admin@test.local', 'user@test.local']);

    const second = await server.connect(ctx.userToken);
    const left = waitFor(admin, 'presence:left', u => u.id === ctx.user.id);
    const noEarlyLeft = expectNoEvent(admin, 'presence:left', 200);
    second.disconnect();
    await noEarlyLeft;
    user.disconnect();
    expect(await left).toMatchObject({ id: ctx.user.id });
    admin.disconnect();
  });
});

describe('Socket.IO: чат', () => {
  let admin;
  let user;
  let other;

  beforeAll(async () => {
    admin = await server.connect(ctx.adminToken);
    user = await server.connect(ctx.userToken);
    other = await server.connect(ctx.otherToken);
  });

  afterAll(() => [admin, user, other].forEach(s => s.disconnect()));

  test('вход в общий чат возвращает историю из MongoDB и оповещает участников', async () => {
    await emitAck(admin, 'chat:join', { room: 'general' });
    const system = waitFor(admin, 'chat:system', m => m.text.includes('user@test.local'));
    const res = await emitAck(user, 'chat:join', { room: 'general' });
    expect(res).toMatchObject({ room: 'general', messages: [], persisted: true });
    expect(await system).toMatchObject({ room: 'general' });
  });

  test('сообщение доставляется всем в комнате и сохраняется', async () => {
    const received = waitFor(admin, 'chat:message', m => m.text === 'Привет');
    const ack = await emitAck(user, 'chat:message', { room: 'general', text: '  Привет  ' });
    expect(ack.ok).toBe(true);
    expect(await received).toMatchObject({ room: 'general', author: { email: 'user@test.local', role: 'user' } });
    expect(await Message.countDocuments({ room: 'general' })).toBe(1);

    const history = await emitAck(other, 'chat:join', { room: 'general' });
    expect(history.messages.map(m => m.text)).toEqual(['Привет']);
  });

  test.each([
    ['пустое сообщение', { room: 'general', text: '   ' }, 'пустым'],
    ['слишком длинное', { room: 'general', text: 'x'.repeat(1001) }, 'длиннее'],
    ['без входа в комнату', { room: 'support:999', text: 'привет' }, 'Сначала войдите'],
    ['неизвестная комната', { room: 'random', text: 'привет' }, 'Сначала войдите']
  ])('ошибка: %s', async (_, payload, message) => {
    const ack = await emitAck(user, 'chat:message', payload);
    expect(ack.error).toContain(message);
  });

  test('индикатор набора текста получают другие участники', async () => {
    const typing = waitFor(admin, 'chat:typing', t => t.user.id === ctx.user.id);
    user.emit('chat:typing', { room: 'general', isTyping: 1 });
    expect(await typing).toMatchObject({ room: 'general', isTyping: true });
    const ignored = expectNoEvent(admin, 'chat:typing');
    user.emit('chat:typing', { room: 'support:1', isTyping: true });
    await ignored;
  });

  test('выход из комнаты', async () => {
    const leftMessage = waitFor(admin, 'chat:system', m => m.text.includes('other@test.local покинул'));
    expect(await emitAck(other, 'chat:leave', { room: 'general' })).toEqual({ ok: true });
    await leftMessage;
    expect((await emitAck(other, 'chat:leave', { room: 'general' })).error).toBeDefined();
  });

  test('ограничение частоты: не больше 5 сообщений за 5 секунд', async () => {
    const results = [];
    for (let i = 0; i < 6; i += 1) {
      results.push(await emitAck(admin, 'chat:message', { room: 'general', text: `спам ${i}` }));
    }
    expect(results.slice(0, 5).every(r => r.ok)).toBe(true);
    expect(results[5].error).toMatch(/Слишком много сообщений/);
  });
});

describe('Socket.IO: поддержка', () => {
  let admin;
  let userInRoom;
  let userElsewhere;
  let other;
  const room = () => `support:${ctx.user.id}`;

  beforeAll(async () => {
    admin = await server.connect(ctx.adminToken);
    userInRoom = await server.connect(ctx.userToken);
    userElsewhere = await server.connect(ctx.userToken);
    other = await server.connect(ctx.otherToken);
  });

  afterAll(() => [admin, userInRoom, userElsewhere, other].forEach(s => s.disconnect()));

  test('пользователь не может войти в чужую комнату поддержки', async () => {
    const res = await emitAck(other, 'chat:join', { room: room() });
    expect(res.error).toBe('Нет доступа к этой комнате');
    expect((await emitAck(other, 'chat:join', { room: 'admins' })).error).toBeDefined();
  });

  test('сообщение пользователя видит администратор вне комнаты (support:activity)', async () => {
    await emitAck(userInRoom, 'chat:join', { room: room() });
    const activity = waitFor(admin, 'support:activity');
    await emitAck(userInRoom, 'chat:message', { room: room(), text: 'Где мой заказ?' });
    expect(await activity).toMatchObject({ room: room(), text: 'Где мой заказ?', author: { role: 'user' } });
  });

  test('ответ администратора получает пользователь вне комнаты (support:reply)', async () => {
    await emitAck(admin, 'chat:join', { room: room() });
    const reply = waitFor(userElsewhere, 'support:reply');
    const notForOthers = expectNoEvent(other, 'support:reply');
    await emitAck(admin, 'chat:message', { room: room(), text: 'Заказ отправлен' });
    expect(await reply).toMatchObject({ room: room(), text: 'Заказ отправлен', author: { role: 'admin' } });
    await notForOthers;
  });

  test('список диалогов доступен только администратору', async () => {
    expect((await emitAck(userInRoom, 'support:dialogs', {})).error).toBe('Доступно только администраторам');
    const { dialogs } = await emitAck(admin, 'support:dialogs', {});
    const userDialog = dialogs.find(d => d.userId === ctx.user.id);
    expect(userDialog).toMatchObject({ email: 'user@test.local', messages: 2, lastText: 'Заказ отправлен', online: true });
    const otherDialog = dialogs.find(d => d.userId === ctx.other.id);
    expect(otherDialog).toMatchObject({ messages: 0, online: true, lastText: null });
  });

  test('ошибка обработчика возвращается клиенту, а сервер продолжает работать', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const dialogsSpy = jest.spyOn(Message, 'supportDialogs').mockRejectedValueOnce(new Error('boom'));
    expect(await emitAck(admin, 'support:dialogs', {})).toEqual({ error: 'Внутренняя ошибка сервера' });
    expect((await emitAck(admin, 'support:dialogs', {})).dialogs).toBeDefined();
    dialogsSpy.mockRestore();
    errorSpy.mockRestore();
  });
});

describe('Socket.IO: уведомления от REST API', () => {
  let admin;
  let user;
  let other;
  let product;

  beforeAll(async () => {
    admin = await server.connect(ctx.adminToken);
    user = await server.connect(ctx.userToken);
    other = await server.connect(ctx.otherToken);
    product = await createProduct({ stock: 5 });
  });

  afterAll(() => [admin, user, other].forEach(s => s.disconnect()));

  test('оформление заказа: order:created получают владелец и администраторы, остатки — все', async () => {
    await api().post('/api/cart/items').set(bearer(ctx.userToken)).send({ productId: product.id, size: 'M', quantity: 2 });
    const forAdmin = waitFor(admin, 'order:created');
    const forOwner = waitFor(user, 'order:created');
    const notForOther = expectNoEvent(other, 'order:created');
    const stock = waitFor(other, 'products:stock');

    const res = await api().post('/api/orders').set(bearer(ctx.userToken)).send({ customer: { name: 'Иван', address: 'г. Минск' } });
    expect((await forAdmin).id).toBe(res.body.data.id);
    expect((await forOwner).id).toBe(res.body.data.id);
    expect(await stock).toEqual([{ id: product.id, stock: 13, variantStock: { '': { S: 5, M: 3, L: 5 } } }]);
    await notForOther;
    product.orderId = res.body.data.id;
  });

  test('смена статуса и правка заказа: order:updated', async () => {
    const statusEvent = waitFor(user, 'order:updated', o => o.status === 'paid');
    await api().patch(`/api/orders/${product.orderId}/status`).set(bearer(ctx.adminToken)).send({ status: 'paid' });
    await statusEvent;

    const order = (await api().get(`/api/orders/${product.orderId}`).set(bearer(ctx.adminToken))).body.data;
    const editEvent = waitFor(user, 'order:updated', o => o.customer.name === 'Иван И.');
    await api().put(`/api/orders/${product.orderId}`).set(bearer(ctx.adminToken))
      .send({ customer: { ...order.customer, name: 'Иван И.' }, items: order.items, status: 'paid' });
    await editEvent;
  });

  test('удаление заказа: order:deleted', async () => {
    const deleted = waitFor(user, 'order:deleted');
    await api().delete(`/api/orders/${product.orderId}`).set(bearer(ctx.adminToken));
    expect(await deleted).toEqual({ id: product.orderId });
  });

  test('корзина сразу бронирует остаток цвета и размера и рассылает его всем', async () => {
    const coloured = await createProduct({ title: 'Худи цветное', colors: ['чёрный', 'серый'], sizes: ['M', 'L'], stock: 3 });
    const added = waitFor(other, 'products:stock', list => list[0].id === coloured.id);
    const res = await api().post('/api/cart/items').set(bearer(ctx.userToken))
      .send({ productId: coloured.id, size: 'L', color: 'серый', quantity: 2 });
    expect(await added).toEqual([{
      id: coloured.id, stock: 10, variantStock: { 'чёрный': { M: 3, L: 3 }, 'серый': { M: 3, L: 1 } }
    }]);

    const removed = waitFor(admin, 'products:stock', list => list[0].id === coloured.id && list[0].stock === 12);
    await api().delete(`/api/cart/items/${res.body.data.item.id}`).set(bearer(ctx.userToken));
    expect((await removed)[0].variantStock['серый']).toEqual({ M: 3, L: 3 });
  });
  test('удаление цвета убирает его из товара и из корзин, владелец получает cart:changed', async () => {
    const shirt = await createProduct({ title: 'Рубашка', colors: ['белый', 'синий'], sizes: ['M', 'L'], stock: 2 });
    await api().post('/api/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'M', color: 'синий', quantity: 1 });
    await api().post('/api/cart/items').set(bearer(ctx.userToken)).send({ productId: shirt.id, size: 'L', color: 'белый', quantity: 1 });
    await api().post('/api/cart/items').set(bearer(ctx.otherToken)).send({ productId: shirt.id, size: 'L', color: 'белый', quantity: 1 });

    const changed = waitFor(user, 'cart:changed');
    const notForOther = expectNoEvent(other, 'cart:changed');
    const res = await api().put(`/api/products/${shirt.id}`).set(bearer(ctx.adminToken)).send({
      title: shirt.title, category: shirt.category, sizes: ['M', 'L'], colors: ['белый'], price: 30,
      variantStock: { 'белый': { M: 2, L: 0 } }, colorImages: {}
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ colors: ['белый'], stock: 2, variantStock: { 'белый': { M: 2, L: 0 } } });
    expect(await changed).toEqual({ productId: shirt.id, message: '«Рубашка» (синий, M) больше нет в продаже — позиция удалена из корзины' });
    await notForOther;

    const cart = await api().get('/api/cart').set(bearer(ctx.userToken));
    expect(cart.body.data.items.filter(i => i.productId === shirt.id).map(i => `${i.color}/${i.size}`)).toEqual(['белый/L']);
    const order = await api().post('/api/orders').set(bearer(ctx.otherToken)).send({ customer: { name: 'Олег', address: 'г. Минск' } });
    expect(order.status).toBe(201);
    await api().delete('/api/cart').set(bearer(ctx.userToken));
  });

  test('удаление размера убирает позиции этого размера из корзин', async () => {
    const pants = await createProduct({ title: 'Брюки', sizes: ['M', 'L'], stock: 3 });
    await api().post('/api/cart/items').set(bearer(ctx.userToken)).send({ productId: pants.id, size: 'L', quantity: 2 });
    const changed = waitFor(user, 'cart:changed');
    await api().put(`/api/products/${pants.id}`).set(bearer(ctx.adminToken))
      .send({ title: pants.title, category: pants.category, sizes: ['M'], price: 30, variantStock: { '': { M: 3 } } });
    expect((await changed).message).toBe('«Брюки» (L) больше нет в продаже — позиция удалена из корзины');
    const cart = await api().get('/api/cart').set(bearer(ctx.userToken));
    expect(cart.body.data.items.some(i => i.productId === pants.id)).toBe(false);
  });

  test('изменение товара рассылает новые остатки всем', async () => {
    const stock = waitFor(user, 'products:stock', list => list[0].stock === 9);
    await api().put(`/api/products/${product.id}`).set(bearer(ctx.adminToken))
      .send({ title: product.title, category: product.category, sizes: product.sizes, price: 30, stock: 9 });
    expect(await stock).toEqual([{ id: product.id, stock: 9, variantStock: { '': { S: 3, M: 3, L: 3 } } }]);
  });
});

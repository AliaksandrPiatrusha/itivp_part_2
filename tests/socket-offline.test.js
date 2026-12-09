const { resetDb, setupUsers, sequelize, startServer, waitFor, emitAck } = require('./helpers');

let ctx;
let server;

beforeAll(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  await resetDb();
  ctx = await setupUsers();
  server = await startServer();
});

afterAll(async () => {
  await server.stop();
  await sequelize.close();
});

describe('Socket.IO без MongoDB', () => {
  test('чат работает без сохранения истории', async () => {
    const admin = await server.connect(ctx.adminToken);
    const user = await server.connect(ctx.userToken);

    const joined = await emitAck(user, 'chat:join', { room: 'general' });
    expect(joined).toMatchObject({ messages: [], persisted: false });
    await emitAck(admin, 'chat:join', { room: 'general' });

    const received = waitFor(admin, 'chat:message');
    const ack = await emitAck(user, 'chat:message', { room: 'general', text: 'без базы' });
    expect(ack.message).toMatchObject({ id: expect.any(String), text: 'без базы' });
    expect(await received).toMatchObject({ text: 'без базы' });

    const { dialogs } = await emitAck(admin, 'support:dialogs', {});
    expect(dialogs).toEqual([expect.objectContaining({ userId: ctx.user.id, messages: 0, online: true })]);
  });
});

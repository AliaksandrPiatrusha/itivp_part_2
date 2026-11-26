let io = null;

const ADMINS_ROOM = 'admins';
const userRoom = userId => `user:${userId}`;

const attach = server => {
  io = server;
};

const toUser = (userId, event, payload) => {
  if (io) io.to(userRoom(userId)).emit(event, payload);
};

const toUserAndAdmins = (userId, event, payload) => {
  if (io) io.to([userRoom(userId), ADMINS_ROOM]).emit(event, payload);
};

const toAll = (event, payload) => {
  if (io) io.emit(event, payload);
};

module.exports = { ADMINS_ROOM, userRoom, attach, toUser, toUserAndAdmins, toAll };

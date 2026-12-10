const colors = require('../models/colors.model');
const notifier = require('../realtime/notifier');
const ApiError = require('../utils/ApiError');
const { parseId, validateColor } = require('../utils/validators');

const announceColors = () => colors.findAll()
  .then(list => notifier.toAll('colors:changed', list))
  .catch(err => console.error('Не удалось разослать цвета:', err.message));

const list = async (req, res) => {
  res.json({ data: await colors.findAll() });
};

const getOne = async (req, res) => {
  const id = parseId(req.params.id);
  const color = await colors.findById(id);
  if (!color) throw ApiError.notFound(`Цвет с id=${id} не найден`);
  res.json({ data: color });
};

const create = async (req, res) => {
  const color = await colors.create(validateColor(req.body));
  res.status(201).location(`/api/colors/${color.id}`).json({ data: color });
  announceColors();
};

module.exports = { list, getOne, create, announceColors };

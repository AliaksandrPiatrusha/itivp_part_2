const { UniqueConstraintError } = require('sequelize');
const { Color, Product } = require('../db/models');
const ApiError = require('../utils/ApiError');
const { defaultHex } = require('../utils/colorHex');

const usedIn = (products, name) => products.filter(p => (p.colors || []).includes(name));

const toDTO = (color, products) => ({
  id: color.id,
  name: color.name,
  hex: color.hex,
  productsCount: usedIn(products, color.name).length,
  createdAt: color.createdAt,
  updatedAt: color.updatedAt
});

const allProducts = () => Product.findAll({ attributes: ['id', 'title', 'colors'] });

const duplicate = name => ApiError.conflict(`Цвет «${name}» уже есть в справочнике`);

const findAll = async () => {
  const [colors, products] = await Promise.all([Color.findAll({ order: [['id', 'ASC']] }), allProducts()]);
  return colors.map(c => toDTO(c, products));
};

const findById = async id => {
  const color = await Color.findByPk(id);
  return color ? toDTO(color, await allProducts()) : null;
};

const create = async data => {
  try {
    const color = await Color.create(data);
    return toDTO(color, await allProducts());
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw duplicate(data.name);
    throw err;
  }
};

const ensure = async names => {
  if (!names?.length) return false;
  const existing = new Set((await Color.findAll({ where: { name: names }, attributes: ['name'] })).map(c => c.name));
  const missing = names.filter(n => !existing.has(n));
  if (missing.length === 0) return false;
  await Color.bulkCreate(missing.map(name => ({ name, hex: defaultHex(name) })), { ignoreDuplicates: true });
  return true;
};

module.exports = { findAll, findById, create, ensure };

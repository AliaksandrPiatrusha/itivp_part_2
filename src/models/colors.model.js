const { UniqueConstraintError } = require('sequelize');
const { sequelize, Color, Product, CartItem } = require('../db/models');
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

const allProducts = transaction => Product.findAll({ attributes: ['id', 'title', 'colors'], transaction });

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

const renameKey = (object, from, to) =>
  Object.fromEntries(Object.entries(object || {}).map(([key, value]) => [key === from ? to : key, value]));

const update = (id, { name, hex }) =>
  sequelize.transaction(async transaction => {
    const color = await Color.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!color) return null;
    const previous = color.name;
    const result = { renamedFrom: null, productIds: [], userIds: [] };

    if (name !== previous) {
      if (await Color.findOne({ where: { name }, transaction })) throw duplicate(name);
      const products = usedIn(await Product.findAll({ transaction, lock: transaction.LOCK.UPDATE }), previous);
      const clash = products.find(p => p.colors.includes(name));
      if (clash) throw ApiError.conflict(`У товара «${clash.title}» уже есть цвет «${name}»`);
      for (const product of products) {
        await product.update({
          colors: product.colors.map(c => (c === previous ? name : c)),
          colorImages: renameKey(product.colorImages, previous, name),
          variantStock: renameKey(product.variantStock, previous, name)
        }, { transaction });
      }
      const productIds = products.map(p => p.id);
      if (productIds.length > 0) {
        const items = await CartItem.findAll({ where: { productId: productIds, color: previous }, transaction });
        await CartItem.update({ color: name }, { where: { productId: productIds, color: previous }, transaction });
        result.userIds = [...new Set(items.map(i => i.userId))];
      }
      Object.assign(result, { renamedFrom: previous, productIds });
    }

    await color.update({ name, hex }, { transaction });
    return { color: toDTO(color, await allProducts(transaction)), ...result };
  });

const remove = async id => {
  const color = await Color.findByPk(id);
  if (!color) return null;
  const products = usedIn(await allProducts(), color.name);
  if (products.length > 0) {
    throw ApiError.conflict(
      `Цвет «${color.name}» используется в товарах (${products.length}): уберите его из товаров, затем удалите`,
      products.map(p => ({ id: p.id, title: p.title }))
    );
  }
  await color.destroy();
  return color;
};

const ensure = async names => {
  if (!names?.length) return false;
  const existing = new Set((await Color.findAll({ where: { name: names }, attributes: ['name'] })).map(c => c.name));
  const missing = names.filter(n => !existing.has(n));
  if (missing.length === 0) return false;
  await Color.bulkCreate(missing.map(name => ({ name, hex: defaultHex(name) })), { ignoreDuplicates: true });
  return true;
};

module.exports = { findAll, findById, create, update, remove, ensure };

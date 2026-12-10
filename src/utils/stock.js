const splitEvenly = (total, colors) =>
  Object.fromEntries(colors.map((c, i) =>
    [c, Math.floor(total / colors.length) + (i < total % colors.length ? 1 : 0)]));

const normalizeStock = ({ colors = [], colorStock, stock = 0 }) => {
  if (colors.length === 0) return { colorStock: {}, stock };
  const given = colorStock && colors.some(c => Object.hasOwn(colorStock, c));
  const byColor = given
    ? Object.fromEntries(colors.map(c => [c, Math.max(0, Number(colorStock[c]) || 0)]))
    : splitEvenly(stock, colors);
  return { colorStock: byColor, stock: Object.values(byColor).reduce((sum, n) => sum + n, 0) };
};

const freeStock = (product, color) => {
  if (!product) return 0;
  if (product.colors?.length > 0) return Number(product.colorStock?.[color]) || 0;
  return product.stock;
};

module.exports = { splitEvenly, normalizeStock, freeStock };

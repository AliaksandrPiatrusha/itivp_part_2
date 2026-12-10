const colorKeys = colors => (colors?.length ? colors : ['']);

const sumOf = values => values.reduce((sum, n) => sum + n, 0);

const splitEvenly = (total, colors, sizes) => {
  const cells = colorKeys(colors).flatMap(c => sizes.map(s => [c, s]));
  const result = Object.fromEntries(colorKeys(colors).map(c => [c, {}]));
  cells.forEach(([c, s], i) => {
    result[c][s] = Math.floor(total / cells.length) + (i < total % cells.length ? 1 : 0);
  });
  return result;
};

const hasAny = (variantStock, colors, sizes) => Boolean(variantStock) &&
  colorKeys(colors).some(c => variantStock[c] && sizes.some(s => Object.hasOwn(variantStock[c], s)));

const normalizeStock = ({ colors = [], sizes = [], variantStock, stock = 0 }) => {
  const byVariant = hasAny(variantStock, colors, sizes)
    ? Object.fromEntries(colorKeys(colors).map(c =>
      [c, Object.fromEntries(sizes.map(s => [s, Math.max(0, Number(variantStock[c]?.[s]) || 0)]))]))
    : splitEvenly(stock, colors, sizes);
  return {
    variantStock: byVariant,
    stock: sumOf(Object.values(byVariant).flatMap(bySize => Object.values(bySize)))
  };
};

const freeStock = (product, color, size) => {
  if (!product) return 0;
  return Number(product.variantStock?.[color || '']?.[size]) || 0;
};

const colorTotal = (product, color) => sumOf(Object.values(product?.variantStock?.[color || ''] || {}).map(Number));

const holdsStock = (product, color, size) =>
  product.sizes.includes(size) && (product.colors.length === 0 ? !color : product.colors.includes(color));

module.exports = { colorKeys, splitEvenly, normalizeStock, freeStock, colorTotal, holdsStock };

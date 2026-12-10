export const COLOR_HEX = {
  'чёрный': '#26262b',
  'белый': '#f6f6f3',
  'молочный': '#efe6d2',
  'серый': '#9b9ea6',
  'графитовый': '#4a4d55',
  'бежевый': '#d8c2a0',
  'коричневый': '#7a5136',
  'хаки': '#7d7b4f',
  'оливковый': '#6c7140',
  'зелёный': '#2f7a50',
  'голубой': '#86acd8',
  'синий': '#2f4f98',
  'тёмно-синий': '#1e2c55',
  'лавандовый': '#b8a6da',
  'розовый': '#e8a3b7',
  'красный': '#c9353b',
  'бордовый': '#7c1f2f',
  'жёлтый': '#eac23b'
};

export const palette = () => Object.keys(COLOR_HEX);

export const registerColors = list => {
  if (!list?.length) return;
  for (const key of Object.keys(COLOR_HEX)) delete COLOR_HEX[key];
  for (const { name, hex } of list) COLOR_HEX[name] = hex;
};

const hashHue = name => [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);

const hslToHex = (h, s, l) => {
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

export const colorHex = name => {
  const key = String(name || '').trim().toLowerCase();
  return COLOR_HEX[key] || (key ? hslToHex(hashHue(key), 0.45, 0.55) : '#c9ccd3');
};

const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = rgb => `#${rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

export const luminance = hex => {
  const [r, g, b] = toRgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const mix = (hex, target, amount) => {
  const a = toRgb(hex);
  const b = toRgb(target);
  return toHex(a.map((v, i) => v + (b[i] - v) * amount));
};

export const shadesOf = name => {
  const base = colorHex(name);
  const light = luminance(base) > 0.6;
  const dark = luminance(base) < 0.05;
  return {
    base,
    shade: light ? mix(base, '#6b6e78', 0.32) : mix(base, '#000000', 0.32),
    deep: light ? mix(base, '#5a5d66', 0.5) : mix(base, '#000000', 0.5),
    detail: dark ? mix(base, '#ffffff', 0.28) : light ? mix(base, '#5a5d66', 0.42) : mix(base, '#000000', 0.42),
    stitch: dark ? mix(base, '#ffffff', 0.4) : mix(base, '#ffffff', light ? 0 : 0.45),
    isLight: light
  };
};

export const photoOf = (product, color) => (color && product?.colorImages?.[color]) || product?.imageUrl || '';

export const stockOf = (product, color, size) => {
  const bySize = product?.variantStock?.[color || ''] || {};
  if (size) return Number(bySize[size]) || 0;
  return Object.values(bySize).reduce((sum, n) => sum + (Number(n) || 0), 0);
};

export const withStock = stocks => {
  const byId = new Map(stocks.map(s => [s.id, s]));
  return item => {
    const id = item.productId ?? item.id;
    if (!byId.has(id)) return item;
    const { stock, variantStock } = byId.get(id);
    const next = { ...item, variantStock: variantStock ?? item.variantStock };
    return item.productId === undefined
      ? { ...next, stock }
      : { ...next, stock: stockOf(next, item.color, item.size) };
  };
};

export const IMAGE_URL_RE = /^(\/[\w\-./]+|https?:\/\/\S+)$/i;

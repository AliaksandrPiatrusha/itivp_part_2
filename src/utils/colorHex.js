const PALETTE = {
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

const defaultHex = name => PALETTE[name] || hslToHex(hashHue(name), 0.45, 0.55);

module.exports = { PALETTE, defaultHex };

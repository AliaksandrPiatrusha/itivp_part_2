import { useId, useState } from 'react';
import { useColors } from '../context/colorsContext';
import { mix, shadesOf } from '../data/colors';
import { mediaUrl } from '../api';

const variantOf = (category, title = '') => {
  const t = title.toLowerCase();
  switch (category) {
    case 'tshirts':
      if (t.includes('поло')) return 'polo';
      if (t.includes('лонгслив') || t.includes('рубашк')) return 'longsleeve';
      if (t.includes('принт')) return 'print';
      return 'tee';
    case 'hoodies':
      if (t.includes('свитшот')) return 'sweatshirt';
      if (t.includes('молни')) return 'zip';
      return 'hoodie';
    case 'jeans':
      if (t.includes('wide') || t.includes('широк')) return 'wide';
      if (t.includes('mom')) return 'mom';
      return 'slim';
    case 'jackets':
      if (t.includes('пухов')) return 'puffer';
      if (t.includes('джинс')) return 'denim';
      return 'windbreaker';
    case 'shoes':
      return t.includes('кед') ? 'canvas' : 'runner';
    default:
      return 'tee';
  }
};

const TEE = 'M118 62 C128 82 172 82 182 62 L230 76 L266 132 L228 152 L214 136 L214 338 Q150 346 86 338 L86 136 L72 152 L34 132 L70 76 Z';

const longBody = (neckDepth = 20) =>
  `M116 62 C126 ${62 + neckDepth} 174 ${62 + neckDepth} 184 62 L230 76 C248 120 262 200 272 262 L240 270 L214 152 L214 338 Q150 346 86 338 L86 152 L60 270 L28 262 C38 200 52 120 70 76 Z`;

const JEANS = {
  slim: 'M92 70 L208 70 Q214 120 212 160 L202 352 L160 352 L150 172 L140 352 L98 352 L88 160 Q86 120 92 70 Z',
  mom: 'M90 70 L210 70 Q222 130 216 180 L202 338 L160 338 L150 178 L140 338 L98 338 L84 180 Q78 130 90 70 Z',
  wide: 'M92 70 L208 70 Q216 130 222 180 L238 352 L164 352 L150 182 L136 352 L62 352 L78 180 Q84 130 92 70 Z'
};

function Garment({ d, c, sheen }) {
  return (
    <>
      <path d={d} fill={c.base} stroke={c.shade} strokeWidth="2.5" strokeLinejoin="round" />
      <path d={d} fill={`url(#${sheen})`} />
    </>
  );
}

function Top({ variant, c, sheen, title }) {
  const contrast = c.isLight ? c.deep : mix(c.base, '#ffffff', 0.85);
  const long = variant !== 'tee' && variant !== 'polo' && variant !== 'print';
  const hooded = variant === 'hoodie' || variant === 'zip';
  return (
    <>
      {hooded && <path d="M104 80 C94 8 206 8 196 80 C180 98 120 98 104 80 Z" fill={c.shade} />}
      <Garment d={long ? longBody(hooded ? 10 : 20) : TEE} c={c} sheen={sheen} />
      {hooded ? (
        <>
          <path d="M118 76 C122 36 178 36 182 76 C170 92 130 92 118 76 Z" fill={c.deep} />
          {variant === 'hoodie' && (
            <g stroke={c.stitch} strokeWidth="3" strokeLinecap="round">
              <path d="M138 88 L134 150" />
              <path d="M162 88 L166 150" />
            </g>
          )}
        </>
      ) : (
        <path d="M116 62 C126 84 174 84 184 62" fill="none" stroke={c.shade} strokeWidth="7" strokeLinecap="round" />
      )}

      {variant === 'polo' && (
        <>
          <path d="M120 60 L150 92 L136 106 L106 70 Z" fill={c.base} stroke={c.detail} strokeWidth="2" strokeLinejoin="round" />
          <path d="M180 60 L150 92 L164 106 L194 70 Z" fill={c.base} stroke={c.detail} strokeWidth="2" strokeLinejoin="round" />
          <rect x="144" y="92" width="12" height="58" rx="2" fill={c.shade} />
          <circle cx="150" cy="108" r="3.2" fill={contrast} />
          <circle cx="150" cy="132" r="3.2" fill={contrast} />
        </>
      )}

      {variant === 'print' && (
        <g fill={contrast} opacity="0.9">
          <rect x="114" y="168" width="14" height="44" />
          <rect x="130" y="150" width="16" height="62" />
          <rect x="148" y="176" width="12" height="36" />
          <rect x="162" y="158" width="14" height="54" />
          <rect x="178" y="184" width="10" height="28" />
          <rect x="110" y="212" width="82" height="4" />
        </g>
      )}

      {variant === 'sweatshirt' && (
        <text x="150" y="190" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="19" letterSpacing="2" fill={contrast}>
          {title.toLowerCase().includes('college') ? 'COLLEGE' : 'MYBASKET'}
        </text>
      )}

      {variant === 'hoodie' && (
        <path d="M106 240 L194 240 L204 300 L96 300 Z" fill="none" stroke={c.detail} strokeWidth="2.5" strokeLinejoin="round" />
      )}

      {variant === 'zip' && (
        <>
          <path d="M150 86 L150 338" stroke={c.detail} strokeWidth="3.5" />
          <rect x="145" y="104" width="10" height="18" rx="3" fill={contrast} />
          <path d="M98 250 Q118 244 136 250 L138 300 L96 300 Z" fill="none" stroke={c.detail} strokeWidth="2.5" />
          <path d="M202 250 Q182 244 164 250 L162 300 L204 300 Z" fill="none" stroke={c.detail} strokeWidth="2.5" />
        </>
      )}

      {long ? (
        <g stroke={c.shade} strokeWidth="6" strokeLinecap="round">
          <path d="M32 252 L62 258" />
          <path d="M268 252 L238 258" />
          {(variant === 'hoodie' || variant === 'zip' || variant === 'sweatshirt') && <path d="M90 326 Q150 334 210 326" />}
        </g>
      ) : (
        <g stroke={c.stitch} strokeWidth="1.6" strokeDasharray="4 4" fill="none" opacity="0.8">
          <path d="M40 126 L72 145" />
          <path d="M260 126 L228 145" />
          <path d="M90 328 Q150 336 210 328" />
        </g>
      )}
    </>
  );
}

function Jeans({ variant, c, sheen }) {
  const stitch = '#d9a04a';
  return (
    <>
      <Garment d={JEANS[variant]} c={c} sheen={sheen} />
      <rect x="90" y="46" width="120" height="26" rx="4" fill={c.shade} stroke={c.deep} strokeWidth="2" />
      <g fill={c.deep}>
        <rect x="104" y="42" width="7" height="32" rx="2" />
        <rect x="146" y="42" width="7" height="32" rx="2" />
        <rect x="189" y="42" width="7" height="32" rx="2" />
      </g>
      <circle cx="150" cy="59" r="5" fill="#c9a24a" stroke="#8d6d26" strokeWidth="1.5" />
      <g fill="none" stroke={stitch} strokeWidth="1.8" strokeDasharray="4 3">
        <path d="M150 74 L150 128 Q150 142 138 148" />
        <path d="M96 82 Q118 96 126 74" />
        <path d="M204 82 Q182 96 174 74" />
        <path d="M92 66 L208 66" />
      </g>
    </>
  );
}

function Jacket({ variant, c, sheen }) {
  const contrast = c.isLight ? c.deep : mix(c.base, '#ffffff', 0.8);
  const hooded = variant !== 'denim';
  return (
    <>
      {hooded && <path d="M104 80 C94 6 206 6 196 80 C180 98 120 98 104 80 Z" fill={c.shade} />}
      <Garment d={longBody(10)} c={c} sheen={sheen} />
      {hooded && <path d="M118 76 C122 34 178 34 182 76 C170 92 130 92 118 76 Z" fill={c.deep} />}

      {variant === 'denim' && (
        <>
          <path d="M116 62 L150 108 L184 62 L198 72 L160 124 L150 114 L140 124 L102 72 Z" fill={c.shade} stroke={c.deep} strokeWidth="2" strokeLinejoin="round" />
          <path d="M150 116 L150 316" stroke={c.deep} strokeWidth="2" />
          {[140, 180, 220, 260, 300].map(y => <circle key={y} cx="150" cy={y} r="4" fill="#c9a24a" stroke="#8d6d26" />)}
          <g fill="none" stroke="#d9a04a" strokeWidth="1.8" strokeDasharray="4 3">
            <rect x="100" y="150" width="38" height="34" rx="3" />
            <rect x="162" y="150" width="38" height="34" rx="3" />
            <path d="M100 162 L138 162" />
            <path d="M162 162 L200 162" />
          </g>
          <rect x="86" y="316" width="128" height="24" rx="3" fill={c.shade} />
        </>
      )}

      {variant === 'puffer' && (
        <>
          <g fill="none" stroke={c.shade} strokeWidth="3" strokeLinecap="round">
            {[130, 170, 210, 250, 290].map(y => <path key={y} d={`M88 ${y} Q150 ${y + 10} 212 ${y}`} />)}
            <path d="M62 150 L80 146" /><path d="M54 190 L82 186" /><path d="M48 230 L84 226" />
            <path d="M238 150 L220 146" /><path d="M246 190 L218 186" /><path d="M252 230 L216 226" />
          </g>
          <path d="M150 88 L150 338" stroke={c.deep} strokeWidth="4" />
        </>
      )}

      {variant === 'windbreaker' && (
        <>
          <path d="M86 168 L214 168 L214 192 L86 192 Z" fill={contrast} opacity="0.85" />
          <path d="M150 88 L150 338" stroke={c.deep} strokeWidth="3.5" />
          <rect x="145" y="104" width="10" height="18" rx="3" fill={contrast} />
          <path d="M90 326 Q150 334 210 326" stroke={c.deep} strokeWidth="3" fill="none" />
        </>
      )}

      <g stroke={c.shade} strokeWidth="6" strokeLinecap="round">
        <path d="M32 252 L62 258" />
        <path d="M268 252 L238 258" />
      </g>
    </>
  );
}

function Shoe({ variant, c, sheen }) {
  const sole = variant === 'canvas' ? '#efede6' : '#f4f4f4';
  const accent = c.isLight ? '#2f4f98' : mix(c.base, '#ffffff', 0.85);
  const upper = 'M40 266 C38 238 60 220 96 212 L150 196 C168 170 190 158 214 156 L240 158 C252 176 256 214 264 266 Z';
  return (
    <g transform="translate(0 20)">
      <path d="M34 266 Q30 300 54 302 L250 302 Q272 300 270 280 L266 262 L38 262 Z" fill={sole} stroke="#c9c9c9" strokeWidth="2" />
      {variant === 'canvas' && <path d="M40 284 L264 284" stroke={c.shade} strokeWidth="4" />}
      {variant === 'runner' && <path d="M40 278 Q150 290 266 272" stroke="#d7d7d7" strokeWidth="3" fill="none" />}
      <Garment d={upper} c={c} sheen={sheen} />
      {variant === 'canvas' && <path d="M40 266 C38 242 54 228 82 222 L90 266 Z" fill={sole} stroke="#c9c9c9" strokeWidth="2" />}
      {variant === 'runner' && (
        <path d="M110 254 C150 244 196 220 236 194" stroke={accent} strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
      <path d="M104 214 L196 166" stroke={c.detail} strokeWidth="3" strokeLinecap="round" />
      <g stroke={c.isLight ? '#9a9da6' : '#f1f1f1'} strokeWidth="3.2" strokeLinecap="round">
        {[0, 1, 2, 3, 4].map(i => {
          const x = 112 + i * 17;
          const y = 210 - i * 9;
          return <path key={i} d={`M${x} ${y} L${x + 12} ${y - 14}`} />;
        })}
      </g>
      <path d="M238 160 L248 206" stroke={c.shade} strokeWidth="7" strokeLinecap="round" />
    </g>
  );
}

export default function ProductImage({ src, ...props }) {
  const [failed, setFailed] = useState(null);
  if (src && failed !== src) {
    return (
      <img
        className={`product-image product-photo ${props.className ?? ''}`}
        src={mediaUrl(src)}
        alt={props.title}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(src)}
      />
    );
  }
  return <ProductDrawing {...props} />;
}

function ProductDrawing({ category, title = '', color, className = '' }) {
  useColors();
  const uid = useId().replace(/:/g, '');
  const sheen = `${uid}-sheen`;
  const c = shadesOf(color);
  const variant = variantOf(category, title);

  let figure;
  if (category === 'jeans') figure = <Jeans variant={variant} c={c} sheen={sheen} />;
  else if (category === 'jackets') figure = <Jacket variant={variant} c={c} sheen={sheen} />;
  else if (category === 'shoes') figure = <Shoe variant={variant} c={c} sheen={sheen} />;
  else figure = <Top variant={variant} c={c} sheen={sheen} title={title} />;

  return (
    <svg className={`product-image ${className}`} viewBox="0 0 300 400" role="img" aria-label={`${title}${color ? `, цвет ${color}` : ''}`}>
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf9f5" />
          <stop offset="1" stopColor="#efe9df" />
        </linearGradient>
        <linearGradient id={sheen} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill={`url(#${uid}-bg)`} />
      <ellipse cx="150" cy={category === 'shoes' ? 326 : 360} rx="112" ry="9" fill="#000000" opacity="0.07" />
      {figure}
    </svg>
  );
}

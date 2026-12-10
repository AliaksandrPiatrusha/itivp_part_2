import { useColors } from '../context/colorsContext';
import { colorHex } from '../data/colors';

export default function ColorSwatches({ colors, value, onChange, size = 'md', label = 'Цвет', soldOut = [] }) {
  useColors();
  if (!colors?.length) return null;
  return (
    <div className={`swatches swatches-${size}`} role="radiogroup" aria-label={label}>
      {colors.map(color => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={soldOut.includes(color) ? `${color}, нет в наличии` : color}
          title={soldOut.includes(color) ? `${color} — нет в наличии` : color}
          className={`swatch ${value === color ? 'active' : ''} ${soldOut.includes(color) ? 'sold-out' : ''}`}
          style={{ '--swatch': colorHex(color) }}
          onClick={e => {
            e.preventDefault();
            e.stopPropagation();
            onChange(color);
          }}
        />
      ))}
    </div>
  );
}

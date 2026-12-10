import { useState } from 'react';

const STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z';

function Star({ fill, size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="star">
      <path d={STAR} fill="#dcdde3" />
      {fill > 0 && (
        <path d={STAR} fill="#f5a623" style={fill < 1 ? { clipPath: `inset(0 ${100 - fill * 100}% 0 0)` } : undefined} />
      )}
    </svg>
  );
}

export default function Stars({ value = 0, size = 16 }) {
  return (
    <span className="stars" role="img" aria-label={`Оценка ${value || 0} из 5`}>
      {[1, 2, 3, 4, 5].map(n => <Star key={n} size={size} fill={Math.max(0, Math.min(1, value - n + 1))} />)}
    </span>
  );
}

const RATING_LABELS = ['', 'Ужасно', 'Плохо', 'Нормально', 'Хорошо', 'Отлично'];

export function StarsInput({ value, onChange, size = 30 }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="stars-input" role="radiogroup" aria-label="Оценка" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} из 5`}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
        >
          <Star size={size} fill={n <= shown ? 1 : 0} />
        </button>
      ))}
      <span className="muted">{RATING_LABELS[shown]}</span>
    </div>
  );
}

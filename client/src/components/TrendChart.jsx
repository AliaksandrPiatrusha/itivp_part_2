import { useEffect, useRef, useState } from 'react';

const HEIGHT = 220;
const PAD = { top: 14, right: 16, bottom: 28, left: 56 };

const niceStep = raw => {
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
};

const ticksFor = (min, max) => {
  if (max <= min) return [min, min + 1];
  const step = niceStep((max - min) / 4);
  const ticks = [];
  for (let v = Math.floor(min / step) * step; v <= max + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
};

function useWidth(ref) {
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

export default function TrendChart({ data, value, format, formatAxis = format, label, domain, tooltip, empty }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const [active, setActive] = useState(null);

  const values = data.map(value);
  const present = values.filter(v => v !== null && v !== undefined);
  const ticks = domain ? domain.ticks : ticksFor(0, Math.max(...present, 0));
  const yMin = domain ? domain.min : 0;
  const yMax = domain ? domain.max : ticks[ticks.length - 1];
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = i => PAD.left + (data.length === 1 ? plotW / 2 : (i * plotW) / (data.length - 1));
  const y = v => PAD.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const segments = [];
  let current = [];
  values.forEach((v, i) => {
    if (v === null || v === undefined) {
      if (current.length) segments.push(current);
      current = [];
    } else current.push([x(i), y(v)]);
  });
  if (current.length) segments.push(current);
  const line = points => points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
  const area = points => `${line(points)}L${points[points.length - 1][0].toFixed(1)},${y(yMin)}L${points[0][0].toFixed(1)},${y(yMin)}Z`;

  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotW / 90))));

  const pick = clientX => {
    const rect = boxRef.current.getBoundingClientRect();
    const rel = clientX - rect.left - PAD.left;
    const index = Math.round((rel / plotW) * (data.length - 1));
    setActive(Math.min(data.length - 1, Math.max(0, index)));
  };

  const onKeyDown = e => {
    if (e.key === 'ArrowRight') setActive(i => Math.min(data.length - 1, (i ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setActive(i => Math.max(0, (i ?? data.length) - 1));
    else if (e.key === 'Escape') setActive(null);
    else return;
    e.preventDefault();
  };

  if (present.length === 0) return <p className="muted chart-empty">{empty}</p>;

  const activeValue = active === null ? null : values[active];
  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active), 90), width - 90);

  return (
    <div className="trend-chart" ref={boxRef}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerMove={e => pick(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive(a => a ?? data.length - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {ticks.map(t => (
          <g key={t}>
            <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="chart-axis" x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{formatAxis(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i % labelEvery === 0 || i === data.length - 1) && (data.length - 1 - i >= labelEvery || i === data.length - 1) ? (
          <text key={d.date} className="chart-axis" x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}>
            {d.short}
          </text>
        ) : null)}
        {segments.map(points => <path key={`a${points[0][0]}`} className="chart-area" d={area(points)} />)}
        {segments.map(points => <path key={`l${points[0][0]}`} className="chart-line" d={line(points)} />)}
        {segments.filter(points => points.length === 1).map(([[px, py]]) => <circle key={`p${px}`} className="chart-dot" cx={px} cy={py} r={4} />)}
        {active !== null && (
          <g>
            <line className="chart-crosshair" x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} />
            {activeValue !== null && activeValue !== undefined && <circle className="chart-dot" cx={x(active)} cy={y(activeValue)} r={5} />}
          </g>
        )}
      </svg>
      {active !== null && (
        <div className="chart-tooltip" style={{ left: tipLeft }} role="status">
          <strong>{data[active].long}</strong>
          {tooltip(data[active])}
        </div>
      )}
    </div>
  );
}

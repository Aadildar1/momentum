import { useEffect, useId, useMemo, useRef, useState } from 'react';

export type RibbonPoint = {
  key: string;
  /** Full label for the tooltip, e.g. "Mon, 21 Dec" */
  label: string;
  /** Short label for the x axis, e.g. "Mon" or "21 Dec" */
  tick: string;
  /** 0–100, or null when nothing was planned */
  value: number | null;
  /** Extra line for the tooltip, e.g. "5 of 8 done" */
  detail: string;
};

const PAD_L = 10;
const PAD_R = 10;
const PAD_T = 48;
const PAD_B = 34;
const DEPTH = 11; // height of the folded "paper" underside

/**
 * Line chart drawn like a folded strip of paper: an angular ink line with shaded
 * facets underneath and a soft shadow. Key points carry big labels; hover or touch
 * shows a crosshair with the exact values.
 */
export function RibbonChart({ points, avg, height = 270 }: { points: RibbonPoint[]; avg: number | null; height?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/:/g, '');

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const innerW = w - PAD_L - PAD_R - 24;
  const xOf = (i: number) => (n <= 1 ? w / 2 : PAD_L + 12 + (i * innerW) / (n - 1));
  const yOf = (v: number) => PAD_T + (1 - v / 100) * (height - PAD_T - PAD_B - DEPTH);

  const valid = useMemo(
    () => points.map((p, i) => (p.value == null ? null : { i, x: xOf(i), y: yOf(p.value), v: p.value })).filter((p): p is { i: number; x: number; y: number; v: number } => p != null),
    [points, w, height], // eslint-disable-line
  );

  // Which points get a big label: last, highest, lowest (and all of them when there's room).
  const labelled = useMemo(() => {
    if (!valid.length) return [] as { i: number; x: number; y: number; below: boolean }[];
    const spacing = innerW / Math.max(1, n - 1);
    const max = valid.reduce((a, b) => (b.v > a.v ? b : a));
    const min = valid.reduce((a, b) => (b.v < a.v ? b : a));
    const last = valid[valid.length - 1];
    const wanted = spacing >= 64 ? [last, ...valid] : [last, max, min];
    const out: { i: number; x: number; y: number; below: boolean }[] = [];
    for (const p of wanted) {
      if (out.some((o) => o.i === p.i)) continue;
      const idx = valid.indexOf(p);
      const prev = valid[idx - 1];
      const next = valid[idx + 1];
      const below = !!(prev || next) && (!prev || prev.v > p.v) && (!next || next.v > p.v) && p.v > 15;
      const ly = below ? p.y + DEPTH + 30 : p.y - 14;
      if (out.some((o) => Math.abs(o.x - p.x) < 52 && Math.abs((o.below ? o.y + DEPTH + 30 : o.y - 14) - ly) < 30)) continue;
      out.push({ i: p.i, x: p.x, y: p.y, below });
    }
    return out;
  }, [valid, innerW, n]);

  const ticks = useMemo(() => {
    const maxTicks = Math.max(2, Math.floor(innerW / 64));
    if (n <= maxTicks) return points.map((_, i) => i);
    const step = (n - 1) / (maxTicks - 1);
    return Array.from({ length: maxTicks }, (_, k) => Math.round(k * step));
  }, [n, innerW, points]);

  const line = valid.map((p, j) => `${j ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const facets = valid.slice(1).map((b, j) => {
    const a = valid[j];
    const slope = (b.y - a.y) / Math.max(1, b.x - a.x); // > 0 means the value fell
    const shade = Math.min(0.42, Math.max(0.08, 0.2 + slope * 0.35));
    return { d: `M${a.x},${a.y} L${b.x},${b.y} L${b.x},${b.y + DEPTH} L${a.x},${a.y + DEPTH} Z`, shade };
  });
  // Soft shadow: a band just under the strip, as if the paper stood off the wall.
  const floor = height - PAD_B;
  const shadow = valid.length
    ? valid.map((p, j) => `${j ? 'L' : 'M'}${p.x},${Math.min(floor, p.y + DEPTH)}`).join(' ') +
      ' ' +
      [...valid].reverse().map((p) => `L${p.x + 6},${Math.min(floor, p.y + DEPTH + 26)}`).join(' ') +
      ' Z'
    : '';

  const pick = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r || !n) return;
    const x = clientX - r.left;
    const i = Math.round(((x - PAD_L - 12) / innerW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  const hp = hover != null ? points[hover] : null;
  const hx = hover != null ? xOf(hover) : 0;
  const hy = hp?.value != null ? yOf(hp.value) : null;
  const avgY = avg != null ? yOf(avg) : null;
  const signature = points.map((p) => p.key + p.value).join('|');

  return (
    <div
      ref={wrap}
      className="ribbon"
      style={{ height }}
      tabIndex={0}
      role="img"
      aria-label={`Line chart of daily completion. ${valid.length ? `Latest ${valid[valid.length - 1].v}%.` : 'No data.'} Use the arrow keys to read each day.`}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerLeave={() => setHover(null)}
      onBlur={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
        if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1));
      }}
    >
      <svg key={signature} width={w} height={height} className="ribbon-svg" aria-hidden>
        <defs>
          <filter id={`blur${uid}`} x="-10%" y="-10%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <clipPath id={`reveal${uid}`}>
            <rect x="0" y="0" height={height} width="0">
              <animate attributeName="width" from="0" to={w} dur="1.1s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.25 0.8 0.3 1" />
            </rect>
          </clipPath>
        </defs>

        {/* baseline */}
        <line x1={PAD_L} x2={w - PAD_R} y1={height - PAD_B} y2={height - PAD_B} className="ribbon-base" />

        <g clipPath={`url(#reveal${uid})`}>
          {shadow && <path d={shadow} className="ribbon-shadow" filter={`url(#blur${uid})`} />}
          {facets.map((f, k) => (
            <path key={k} d={f.d} className="ribbon-facet" style={{ fillOpacity: f.shade }} />
          ))}
          <path d={line} className="ribbon-line" />
        </g>

        {avgY != null && (
          <g className="ribbon-avg">
            <line x1={PAD_L} x2={w - PAD_R} y1={avgY} y2={avgY} />
            <text x={w - PAD_R} y={avgY - 6} textAnchor="end">Avg {avg}%</text>
          </g>
        )}

        {labelled.map((l, k) => (
          <g key={l.i} className="ribbon-label" style={{ animationDelay: `${0.5 + k * 0.12}s` }}>
            <circle cx={l.x} cy={l.y} r={3.5} />
            <text x={l.x} y={l.below ? l.y + DEPTH + 30 : l.y - 14} textAnchor="middle">
              <tspan className="ribbon-num">{points[l.i].value}</tspan>
              <tspan className="ribbon-unit">%</tspan>
            </text>
          </g>
        ))}

        {ticks.map((i) => (
          <text key={i} x={xOf(i)} y={height - 10} textAnchor="middle" className={`ribbon-tick${hover === i ? ' on' : ''}`}>
            {points[i].tick}
          </text>
        ))}

        {hover != null && (
          <g className="ribbon-hover">
            <line x1={hx} x2={hx} y1={PAD_T - 20} y2={height - PAD_B} />
            {hy != null && <circle cx={hx} cy={hy} r={5.5} />}
          </g>
        )}
      </svg>

      {hp && (
        <div className="ribbon-tip" style={{ left: Math.min(w - 90, Math.max(90, hx)), top: Math.max(0, (hy ?? PAD_T) - 84) }}>
          <div className="ribbon-tip-date">{hp.label}</div>
          <div className="ribbon-tip-val">{hp.value == null ? 'Nothing planned' : `${hp.value}%`}</div>
          {hp.value != null && <div className="ribbon-tip-detail">{hp.detail}</div>}
        </div>
      )}
    </div>
  );
}

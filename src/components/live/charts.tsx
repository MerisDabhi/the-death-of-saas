import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { full } from '../../lib/live';

/* ==========================================================================
   Shared chart chrome.

   Colour rules followed here (see the project's data-viz notes):
   · magnitude bars are ONE hue — length carries the value, never lightness
   · the categorical slots (--viz-1..3) are a validated three-slot palette:
     dark  #1FA95C #5B8DEF #D2629F   ·   light #00843A #2A6FD8 #C4478A
     both pass the lightness band, chroma floor, all-pairs CVD separation
     (ΔE 8.3 / 9.8) and 3:1 contrast against their own surface
   · text never wears a series colour — a swatch beside it carries identity
   ========================================================================== */

export const VIZ = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'] as const;
const series = (i: number, alpha = 1) =>
  `rgb(${VIZ[i % VIZ.length]}${alpha === 1 ? '' : ` / ${alpha}`})`;

/** Measures a block so the SVG can be laid out in real pixels, not stretched. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * p;
}

/* ==========================================================================
   Card
   ========================================================================== */

export function Card({
  title,
  hint,
  action,
  children,
  className = '',
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex flex-col p-4 sm:p-5 ${className}`}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="label !text-on-surface-variant">{title}</h2>
          {hint && <p className="mt-1 text-[11px] text-faint">{hint}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Header-mounted toggle that swaps a chart for its table twin. */
export function TableToggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="shrink-0 rounded-md border border-hair px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint transition-colors hover:border-hair-strong hover:text-on-surface"
    >
      {on ? 'chart' : 'table'}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-[80px] items-center justify-center text-center text-[12px] text-faint">
      {children}
    </p>
  );
}

/* ==========================================================================
   Stat tile
   ========================================================================== */

export function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex flex-col gap-1 bg-card px-4 py-4">
      {/* proportional figures: tabular-nums makes a standalone number look loose */}
      <span className="font-display text-[28px] leading-none text-on-surface">{value}</span>
      <span className="label">{label}</span>
      {sub && <span className="text-[11px] text-faint">{sub}</span>}
    </div>
  );
}

/* ==========================================================================
   Horizontal magnitude bars — one hue, 8px mark, 4px rounded data-end.
   Category and value are always visible as text, so the rows are their own
   table view and the tooltip only ever adds a second dimension.
   ========================================================================== */

export interface BarRow {
  key: string;
  label: ReactNode;
  /** plain-text label, used for the tooltip and screen readers */
  name: string;
  value: number;
  detail?: string;
}

export function BarRows({
  rows,
  unit,
  total,
}: {
  rows: BarRow[];
  unit: string;
  total?: number;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const sum = total ?? rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => {
        const pct = sum > 0 ? (r.value / sum) * 100 : 0;
        return (
          <li
            key={r.key}
            className="group -mx-2 rounded-md px-2 py-1 transition-colors hover:bg-surface-container"
            title={`${r.name} — ${full(r.value)} ${unit}${
              r.detail ? ` · ${r.detail}` : ''
            } · ${pct.toFixed(1)}% of range`}
          >
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-on-surface">
                {r.label}
              </span>
              <span className="tnum shrink-0 text-[12.5px] font-semibold text-on-surface">
                {full(r.value)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-[2px] bg-hair/70">
              <div
                className="h-full"
                style={{
                  width: `${Math.max(1.5, (r.value / max) * 100)}%`,
                  background: series(0),
                  borderRadius: '0 4px 4px 0',
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ==========================================================================
   Column chart — one bar series, optional second line series.
   Both series are counts on one axis; there is never a second y-scale.
   ========================================================================== */

export interface ColumnPoint {
  key: string;
  /** axis tick text — pass '' to skip the tick */
  tick: string;
  /** tooltip heading */
  tip: string;
  a: number;
  b?: number;
}

function columnPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  if (h <= 0.5) return '';
  return `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${
    x + w
  },${y + r} L${x + w},${y + h} Z`;
}

export function ColumnChart({
  points,
  aName,
  bName,
  height = 210,
  unit = 'visits',
}: {
  points: ColumnPoint[];
  aName: string;
  bName?: string;
  height?: number;
  unit?: string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const hasB = bName != null && points.some((p) => p.b != null);

  if (table) {
    return (
      <div>
        <div className="mb-3 flex justify-end">
          <TableToggle on onClick={() => setTable(false)} />
        </div>
        <div className="max-h-[280px] overflow-y-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-card">
              <tr className="text-faint">
                <th className="py-1.5 font-normal">period</th>
                <th className="py-1.5 text-right font-normal">{aName}</th>
                {hasB && <th className="py-1.5 text-right font-normal">{bName}</th>}
              </tr>
            </thead>
            <tbody className="tnum">
              {points.map((p) => (
                <tr key={p.key} className="border-t border-hair">
                  <td className="py-1.5 text-on-surface-variant">{p.tip}</td>
                  <td className="py-1.5 text-right text-on-surface">{full(p.a)}</td>
                  {hasB && <td className="py-1.5 text-right text-on-surface">{full(p.b ?? 0)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const padL = 34;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const W = Math.max(240, w);
  const plotW = Math.max(1, W - padL - padR);
  const plotH = Math.max(1, height - padT - padB);
  const base = padT + plotH;

  const max = niceMax(Math.max(1, ...points.map((p) => Math.max(p.a, p.b ?? 0))));
  const band = plotW / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(24, band - 2)); // 2px surface gap between neighbours
  const yOf = (v: number) => base - (v / max) * plotH;
  const xOf = (i: number) => padL + i * band + band / 2;

  // A midpoint tick is only worth drawing when it lands on a whole number —
  // "3" for a 2.5 gridline is worse than no gridline.
  const ticks = max >= 10 ? [0, max / 2, max] : [0, max];
  const linePts = hasB ? points.map((p, i) => `${xOf(i)},${yOf(p.b ?? 0)}`).join(' ') : '';
  const lastB = points.length - 1;

  const pick = (clientX: number, el: SVGSVGElement) => {
    const rect = el.getBoundingClientRect();
    const i = Math.floor((clientX - rect.left - padL) / band);
    setHover(i >= 0 && i < points.length ? i : null);
  };

  const hp = hover != null ? points[hover] : null;

  return (
    <div ref={ref} className="relative">
      {hasB && (
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <LegendItem shape="rect" color={series(0)} label={aName} />
          <LegendItem shape="line" color={series(1)} label={bName!} />
        </div>
      )}
      <svg
        width={W}
        height={height}
        role="img"
        aria-label={`${aName} by period`}
        tabIndex={0}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-primary"
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)}
        onFocus={() => setHover((h) => h ?? points.length - 1)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            setHover((h) => {
              const n = (h ?? points.length - 1) + (e.key === 'ArrowRight' ? 1 : -1);
              return Math.max(0, Math.min(points.length - 1, n));
            });
          }
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              x2={W - padR}
              y1={yOf(t)}
              y2={yOf(t)}
              stroke="rgb(var(--c-hair))"
              strokeWidth={1}
            />
            <text
              x={padL - 7}
              y={yOf(t) + 3.5}
              textAnchor="end"
              className="tnum"
              fontSize={10}
              fill="rgb(var(--c-on-surface-faint))"
            >
              {t >= 1000 ? `${Math.round(t / 100) / 10}k` : String(Math.round(t))}
            </text>
          </g>
        ))}

        {hp && (
          <line
            x1={xOf(hover!)}
            x2={xOf(hover!)}
            y1={padT}
            y2={base}
            stroke="rgb(var(--c-hair-strong))"
            strokeWidth={1}
          />
        )}

        {points.map((p, i) => {
          const h = Math.max(0, base - yOf(p.a));
          return (
            <g key={p.key}>
              <path
                d={columnPath(xOf(i) - barW / 2, yOf(p.a), barW, h)}
                fill={series(0)}
                opacity={hover == null || hover === i ? 1 : 0.55}
              />
              {p.tick && (
                <text
                  x={xOf(i)}
                  y={height - 6}
                  textAnchor="middle"
                  className="tnum"
                  fontSize={10}
                  fill="rgb(var(--c-on-surface-faint))"
                >
                  {p.tick}
                </text>
              )}
            </g>
          );
        })}

        {hasB && (
          <>
            <polyline
              points={linePts}
              fill="none"
              stroke={series(1)}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {/* endpoint marker with a 2px surface ring so it survives overlap */}
            <circle
              cx={xOf(lastB)}
              cy={yOf(points[lastB]?.b ?? 0)}
              r={4}
              fill={series(1)}
              stroke="rgb(var(--c-card))"
              strokeWidth={2}
            />
          </>
        )}
      </svg>

      {hp && (
        <div
          className="pointer-events-none absolute top-0 z-10 min-w-[132px] -translate-x-1/2 rounded-lg border border-hair-strong bg-surface-container-high px-2.5 py-2 shadow-lift"
          style={{
            left: Math.min(W - 74, Math.max(74, xOf(hover!))),
          }}
        >
          <div className="mb-1 text-[10px] uppercase tracking-[0.12em] text-faint">{hp.tip}</div>
          <TipRow shape="rect" color={series(0)} label={aName} value={hp.a} />
          {hasB && <TipRow shape="line" color={series(1)} label={bName!} value={hp.b ?? 0} />}
        </div>
      )}

      <div className="mt-2 flex justify-end">
        <TableToggle on={false} onClick={() => setTable(true)} />
      </div>
      <span className="sr-only">{`${full(points.reduce((s, p) => s + p.a, 0))} ${unit} across ${
        points.length
      } periods.`}</span>
    </div>
  );
}

function LegendItem({
  shape,
  color,
  label,
}: {
  shape: 'rect' | 'line';
  color: string;
  label: string;
}) {
  return (
    <span className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
      <Swatch shape={shape} color={color} />
      {label}
    </span>
  );
}

function Swatch({ shape, color }: { shape: 'rect' | 'line'; color: string }) {
  return shape === 'rect' ? (
    <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: color }} />
  ) : (
    <span className="h-0.5 w-3.5 shrink-0 rounded-full" style={{ background: color }} />
  );
}

function TipRow({
  shape,
  color,
  label,
  value,
}: {
  shape: 'rect' | 'line';
  color: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <Swatch shape={shape} color={color} />
      {/* value leads, label follows — the reader already knows the series */}
      <span className="tnum text-[13px] font-semibold text-on-surface">{full(value)}</span>
      <span className="text-[11px] text-on-surface-variant">{label}</span>
    </div>
  );
}

/* ==========================================================================
   Stacked composition bar — used where the parts genuinely make a whole.
   Segments are separated by a 2px surface gap, never a stroke.
   ========================================================================== */

export function StackedBar({
  parts,
  unit,
}: {
  parts: { key: string; label: string; n: number }[];
  unit: string;
}) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  if (!total) return <Empty>no data yet</Empty>;
  const shown = parts.slice(0, 3);
  const rest = parts.slice(3).reduce((s, p) => s + p.n, 0);
  const all = rest > 0 ? [...shown, { key: '__other', label: 'other', n: rest }] : shown;

  return (
    <div>
      <div className="flex h-6 w-full gap-[2px] overflow-hidden rounded-[3px]">
        {all.map((p, i) => (
          <div
            key={p.key}
            className="h-full"
            style={{
              flex: `${p.n} 0 0`,
              background: i < 3 ? series(i) : 'rgb(var(--c-hair-strong))',
            }}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {all.map((p, i) => (
          <li key={p.key} className="flex items-center gap-2 text-[12px]">
            <Swatch shape="rect" color={i < 3 ? series(i) : 'rgb(var(--c-hair-strong))'} />
            <span className="flex-1 truncate text-on-surface">{p.label}</span>
            <span className="tnum text-on-surface-variant">
              {((p.n / total) * 100).toFixed(0)}%
            </span>
            <span className="tnum w-10 text-right font-semibold text-on-surface">
              {full(p.n)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-faint">
        {full(total)} {unit}
      </p>
    </div>
  );
}

/** Small helper so charts hold their last render (dimmed) while refetching. */
export function Refetching({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div className={busy ? 'opacity-60 transition-opacity duration-200' : 'transition-opacity duration-200'}>
      {children}
    </div>
  );
}

/** Ticks off a repeating timer; used for the "updated Ns ago" readout. */
export function useTick(ms: number) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

import { useEffect, useRef, useState } from 'react';
import { decodeLandDots } from '../../data/globe-land';
import { COUNTRY_GEO, countryName } from '../../data/country-geo';
import { flagUrl, full } from '../../lib/live';

const RAD = Math.PI / 180;
/** Lean the north pole toward the viewer so the sphere reads as a sphere. */
const TILT = 19 * RAD;
const COS_T = Math.cos(TILT);
const SIN_T = Math.sin(TILT);
/** One full turn every two minutes. */
const DEG_PER_SEC = 3;

export interface GlobeMarker {
  cc: string;
  n: number;
}

interface Props {
  /** sessions on the site right now, by country */
  live: GlobeMarker[];
  /** countries seen in the selected range — plotted dim, so the globe is never blank */
  ambient: GlobeMarker[];
}

interface Hover {
  cc: string;
  n: number;
  online: boolean;
  x: number;
  y: number;
}

interface Plotted {
  cc: string;
  n: number;
  online: boolean;
  x: number;
  y: number;
  r: number;
}

/** Reads the live theme tokens so the globe follows the light/dark flip. */
function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => (cs.getPropertyValue(name) || fallback).trim();
  return {
    land: v('--c-on-surface-faint', '106 114 106'),
    live: v('--c-primary', '51 230 103'),
    hair: v('--c-hair-strong', '56 63 56'),
    lit: v('--c-surface-container-high', '30 35 30'),
    dim: v('--c-background', '11 13 11'),
  };
}

/** Tailwind tokens are bare "r g b" triples; canvas wants a colour string. */
function rgba(triple: string, alpha = 1): string {
  const [r, g, b] = triple.split(/[\s,]+/);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function Globe({ live, ambient }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plotted = useRef<Plotted[]>([]);
  const markers = useRef<{ live: GlobeMarker[]; ambient: GlobeMarker[] }>({ live, ambient });
  const [hover, setHover] = useState<Hover | null>(null);

  // Keep the draw loop reading fresh marker data without restarting it.
  useEffect(() => {
    markers.current = { live, ambient };
  }, [live, ambient]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dots = decodeLandDots();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let theme = readTheme();
    let css = 0;
    let dpr = 1;

    const themeWatcher = new MutationObserver(() => {
      theme = readTheme();
    });
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const resize = () => {
      css = wrap.clientWidth;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(css * dpr);
      canvas.height = Math.round(css * dpr);
      canvas.style.width = `${css}px`;
      canvas.style.height = `${css}px`;
    };
    resize();
    // Setting canvas.width clears it, so a resize must repaint immediately —
    // otherwise a tab that is resized while hidden (no animation frames are
    // delivered to a background tab) shows an empty box until it is looked at.
    // The observer fires after this effect body, so `render` is defined by then.
    const ro = new ResizeObserver(() => {
      resize();
      render(performance.now());
    });
    ro.observe(wrap);

    let rot = -30;
    let last = performance.now();
    let raf = 0;

    const render = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!still) rot = (rot + DEG_PER_SEC * dt) % 360;

      const size = css * dpr;
      const cx = size / 2;
      const cy = size / 2;
      // 0.405 rather than half the box: the instrument bezel and its ticks live
      // outside the limb (out to R * 1.21) and must still fit the canvas.
      const R = size * 0.405;
      ctx.clearRect(0, 0, size, size);

      // atmosphere: a halo just outside the limb. Its inner stop bleeds across
      // the whole disc, which the sphere body then paints over.
      const halo = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.17);
      halo.addColorStop(0, rgba(theme.live, 0.16));
      halo.addColorStop(1, rgba(theme.live, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.17, 0, Math.PI * 2);
      ctx.fill();

      // the body: lit from the upper left, falling off to the background at the
      // limb. This shading is what makes a flat disc read as a sphere.
      const body = ctx.createRadialGradient(
        cx - R * 0.34,
        cy - R * 0.38,
        R * 0.05,
        cx,
        cy,
        R * 1.05,
      );
      body.addColorStop(0, rgba(theme.lit, 1));
      body.addColorStop(1, rgba(theme.dim, 1));
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // the sphere's own edge
      ctx.strokeStyle = rgba(theme.hair, 0.9);
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();

      const project = (lat: number, lon: number) => {
        const phi = lat * RAD;
        const lam = (lon + rot) * RAD;
        const cosPhi = Math.cos(phi);
        const x = cosPhi * Math.sin(lam);
        const y = Math.sin(phi);
        const z = cosPhi * Math.cos(lam);
        return {
          x: cx + x * R,
          y: cy - (y * COS_T - z * SIN_T) * R,
          z: y * SIN_T + z * COS_T,
        };
      };

      // graticule: 30° parallels and meridians, drawn under the land. Faint on
      // purpose — it is what makes the rotation legible when a hemisphere is
      // mostly ocean and no land dots are moving.
      ctx.strokeStyle = rgba(theme.hair, 0.85);
      ctx.lineWidth = Math.max(0.5, dpr * 0.55);
      type Pt = { lat: number; lon: number };
      const stroke = (points: Pt[]) => {
        ctx.beginPath();
        let pen = false;
        for (const q of points) {
          const p = project(q.lat, q.lon);
          if (p.z <= 0.03) {
            pen = false;
            continue;
          }
          if (pen) ctx.lineTo(p.x, p.y);
          else {
            ctx.moveTo(p.x, p.y);
            pen = true;
          }
        }
        ctx.stroke();
      };
      for (let lat = -60; lat <= 60; lat += 30) {
        const ring: Pt[] = [];
        for (let lon = 0; lon <= 360; lon += 4) ring.push({ lat, lon });
        stroke(ring);
      }
      for (let lon = 0; lon < 360; lon += 30) {
        const arc: Pt[] = [];
        for (let lat = -84; lat <= 84; lat += 4) arc.push({ lat, lon });
        stroke(arc);
      }

      // instrument bezel: a ticked ring outside the limb with a slow sweep.
      // Pure decoration — it frames the sphere and says "instrument", but it
      // never encodes a value.
      const bezel = R * 1.15;
      ctx.strokeStyle = rgba(theme.hair, 0.9);
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, bezel, 0, Math.PI * 2);
      ctx.stroke();

      for (let deg = 0; deg < 360; deg += 5) {
        const major = deg % 30 === 0;
        const a = deg * RAD;
        const r0 = bezel + dpr * 2;
        const r1 = bezel + dpr * (major ? 6 : 3.5);
        ctx.strokeStyle = rgba(theme.hair, major ? 1 : 0.55);
        ctx.lineWidth = major ? dpr * 1.1 : dpr * 0.7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }

      if (!still) {
        // one sweep every 8 seconds, independent of the globe's own rotation
        const head = ((now / 8000) % 1) * Math.PI * 2;
        const tail = Math.PI / 3;
        for (let i = 0; i < 14; i++) {
          const t = i / 14;
          ctx.strokeStyle = rgba(theme.live, 0.5 * (1 - t));
          ctx.lineWidth = dpr * 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, bezel, head - tail * t, head - tail * ((i + 1) / 14));
          ctx.stroke();
        }
      }

      // land
      const base = 1.3 * dpr;
      ctx.fillStyle = rgba(theme.land, 1);
      for (let i = 0; i < dots.length; i += 2) {
        const p = project(dots[i], dots[i + 1]);
        if (p.z <= 0.02) continue;
        // near the limb the dots shrink and fade, which is what sells the curve
        const depth = Math.min(1, p.z * 1.9);
        ctx.globalAlpha = 0.26 + depth * 0.62;
        const r = base * (0.52 + depth * 0.55);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // visitors, plotted at their country's centroid — never at a real location
      const next: Plotted[] = [];
      const pulse = still ? 1 : 0.55 + 0.45 * Math.sin(now / 520);

      const plot = (m: GlobeMarker, online: boolean) => {
        const geo = COUNTRY_GEO[m.cc?.toUpperCase()];
        if (!geo) return;
        const p = project(geo.lat, geo.lon);
        if (p.z <= 0.04) return;
        const depth = Math.min(1, p.z * 1.9);
        const r = (online ? 3.1 : 2.2) * dpr + Math.min(4.4 * dpr, Math.sqrt(m.n) * 1.5 * dpr);
        const rgb = online ? theme.live : theme.land;

        if (online) {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.4);
          g.addColorStop(0, rgba(rgb, 0.42 * pulse * depth));
          g.addColorStop(1, rgba(rgb, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 4.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = rgba(rgb, online ? 0.55 + 0.45 * depth : 0.3 + 0.35 * depth);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        next.push({ cc: m.cc, n: m.n, online, x: p.x / dpr, y: p.y / dpr, r: r / dpr });
      };

      const liveSet = new Set(markers.current.live.map((m) => m.cc));
      for (const m of markers.current.ambient) if (!liveSet.has(m.cc)) plot(m, false);
      for (const m of markers.current.live) plot(m, true);

      plotted.current = next;
    };

    const loop = (now: number) => {
      render(now);
      raf = requestAnimationFrame(loop);
    };

    // Paint once up front: a tab that loads in the background gets no
    // animation frames at all, and would otherwise reveal a blank disc.
    render(last);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      themeWatcher.disconnect();
    };
  }, []);

  /** Nearest marker within a generous radius — never a pinpoint target. */
  const pick = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: Plotted | null = null;
    let bestD = 24;
    for (const p of plotted.current) {
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < Math.max(bestD, p.r + 12)) {
        best = p;
        bestD = d;
      }
    }
    setHover(best ? { cc: best.cc, n: best.n, online: best.online, x: best.x, y: best.y } : null);
  };

  return (
    <div ref={wrapRef} className="relative mx-auto w-full max-w-[520px]">
      <canvas
        ref={canvasRef}
        className="block h-auto w-full"
        role="img"
        aria-label={`Rotating globe. ${live.length} ${
          live.length === 1 ? 'country has' : 'countries have'
        } someone on the site right now.`}
        onPointerMove={(e) => pick(e.clientX, e.clientY)}
        onPointerLeave={() => setHover(null)}
      />
      {hover && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-hair-strong bg-surface-container-high px-2.5 py-1.5 shadow-lift"
          style={{ left: hover.x, top: hover.y - 10 }}
        >
          <div className="flex items-center gap-2">
            <img
              src={flagUrl(hover.cc, 20)}
              srcSet={`${flagUrl(hover.cc, 40)} 2x`}
              alt=""
              width={16}
              height={12}
              className="h-3 w-4 rounded-[2px] object-cover"
            />
            <span className="text-[12px] font-semibold text-on-surface">
              {countryName(hover.cc)}
            </span>
            <span className="tnum text-[12px] text-on-surface-variant">
              {full(hover.n)} {hover.online ? (hover.n === 1 ? 'reader' : 'readers') : 'visits'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

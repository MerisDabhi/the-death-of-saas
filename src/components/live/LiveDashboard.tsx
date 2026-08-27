import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe from './Globe';
import {
  BarRows,
  Card,
  ColumnChart,
  Empty,
  Refetching,
  StatTile,
  useTick,
  type BarRow,
  type ColumnPoint,
} from './charts';
import { countryName } from '../../data/country-geo';
import {
  ago,
  bucketLabel,
  bucketRange,
  fetchPulse,
  fetchStats,
  flagUrl,
  full,
  shortDate,
  type Pulse,
  type Stats,
} from '../../lib/live';

const RANGES = [
  { days: 1, label: '24 hours', short: '24H' },
  { days: 7, label: '7 days', short: '7D' },
  { days: 30, label: '30 days', short: '30D' },
  { days: 90, label: '90 days', short: '90D' },
];

const PULSE_MS = 5000;
const STATS_MS = 60000;

/** Countries whose names take a definite article in "someone in …". */
const THE = new Set([
  'Netherlands',
  'Philippines',
  'Bahamas',
  'Maldives',
  'Gambia',
  'Czech Republic',
  'Dominican Republic',
  'Central African Republic',
  'Republic of the Congo',
  'Democratic Republic of the Congo',
  'Ivory Coast',
]);

function whereFrom(cc: string | null): string {
  if (!cc) return 'somewhere unmapped';
  const name = countryName(cc);
  return THE.has(name) || name.startsWith('United ') ? `the ${name}` : name;
}

function Flag({ cc, size = 20 }: { cc: string; size?: 20 | 40 }) {
  return (
    <img
      src={flagUrl(cc, size)}
      srcSet={`${flagUrl(cc, size === 20 ? 40 : 80)} 2x`}
      alt=""
      width={16}
      height={12}
      loading="lazy"
      className="h-3 w-4 shrink-0 rounded-[2px] object-cover"
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
      }}
    />
  );
}

/** Placeholder that holds the layout while the first fetch is in flight. */
function Skel({ className = '' }: { className?: string }) {
  return <span className={`inline-block animate-pulse rounded bg-hair ${className}`} />;
}

export default function LiveDashboard() {
  const [days, setDays] = useState(7);
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [allCountries, setAllCountries] = useState(false);
  const pulseAt = useRef(0);

  /* ---- live pulse, every 5s while the tab is visible ---- */
  useEffect(() => {
    let alive = true;
    // `force` covers the first load: a tab that opens in the background should
    // still fill in, so it is already current the moment it is looked at.
    const run = async (force = false) => {
      if (!force && document.visibilityState !== 'visible') return;
      try {
        const p = await fetchPulse();
        if (!alive) return;
        pulseAt.current = Date.now();
        setPulse(p);
        setPulseError(null);
      } catch (e) {
        if (alive) setPulseError(e instanceof Error ? e.message : 'could not reach the live feed');
      }
    };
    const tick = () => run();
    run(true);
    const id = setInterval(tick, PULSE_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  /* ---- range stats: on range change, then every minute ---- */
  const loadStats = useCallback(async (d: number) => {
    setBusy(true);
    try {
      const s = await fetchStats(d);
      setStats(s);
      setStatsError(null);
    } catch (e) {
      setStatsError(e instanceof Error ? e.message : 'could not load the range stats');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    loadStats(days);
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') loadStats(days);
    }, STATS_MS);
    return () => clearInterval(id);
  }, [days, loadStats]);

  const range = RANGES.find((r) => r.days === days) ?? RANGES[1];

  const countryRows: BarRow[] = useMemo(
    () =>
      (stats?.countries ?? []).slice(0, 12).map((c) => ({
        key: c.cc,
        name: countryName(c.cc),
        label: (
          <span className="flex items-center gap-2">
            <Flag cc={c.cc} />
            <span className="truncate">{countryName(c.cc)}</span>
          </span>
        ),
        value: c.visits,
        detail: `${full(c.sessions)} ${c.sessions === 1 ? 'session' : 'sessions'}`,
      })),
    [stats],
  );

  const pageRows: BarRow[] = useMemo(
    () =>
      (stats?.pages ?? []).slice(0, 12).map((p) => ({
        key: p.path,
        name: p.path,
        label: (
          <a href={p.path} className="truncate hover:text-primary hover:underline">
            {p.path}
          </a>
        ),
        value: p.visits,
        detail: `${full(p.sessions)} ${p.sessions === 1 ? 'session' : 'sessions'}`,
      })),
    [stats],
  );

  const seriesPoints: ColumnPoint[] = useMemo(() => {
    if (!stats) return [];
    const s = stats.series;
    const every = Math.max(1, Math.ceil(s.length / 8));
    return s.map((p, i) => ({
      key: p.t,
      // 6-hour buckets are labelled once per calendar day. Labelling every
      // nth bucket would print the same clock time over and over, and the
      // buckets are UTC-aligned so "local midnight" may never occur at all.
      tick:
        stats.bucket === '6h'
          ? i === 0 || new Date(p.t).getDate() !== new Date(s[i - 1].t).getDate()
            ? bucketLabel(p.t, 'day')
            : ''
          : i % every === 0
            ? bucketLabel(p.t, stats.bucket)
            : '',
      tip: bucketRange(p.t, stats.bucket),
      a: p.visits,
      b: p.s,
    }));
  }, [stats]);

  const ambient = useMemo(
    () => (stats?.countries ?? []).slice(0, 40).map((c) => ({ cc: c.cc, n: c.visits })),
    [stats],
  );

  const online = pulse?.online ?? 0;
  const countryChips = stats?.countries ?? [];
  const chips = allCountries ? countryChips : countryChips.slice(0, 6);

  // Only a total failure is worth interrupting the page for. A blip while we
  // already hold data is reported quietly next to the freshness readout.
  const dead = !pulse && !stats && (pulseError || statsError);

  return (
    <div className="flex flex-col gap-8">
      {/* ================= hero: globe + live console ================= */}
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:gap-12">
        <div className="relative">
          <Globe live={pulse?.points ?? []} ambient={ambient} />
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10.5px] text-faint">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary shadow-glow" />
              on the site now
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-faint" />
              seen in the last {range.label}
            </span>
          </div>
        </div>

        {/* the console: corner brackets frame the one hero figure */}
        <div className="relative min-w-0 rounded-xl border border-hair bg-card/60 p-6 sm:p-7">
          <Bracket className="left-[-1px] top-[-1px]" />
          <Bracket className="right-[-1px] top-[-1px] rotate-90" />
          <Bracket className="bottom-[-1px] right-[-1px] rotate-180" />
          <Bracket className="bottom-[-1px] left-[-1px] -rotate-90" />

          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-primary" />
            live now
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <span className="font-display text-[clamp(3.25rem,7.5vw,5rem)] font-bold leading-none tracking-tight text-on-surface">
              {pulse ? full(online) : <Skel className="h-[0.72em] w-[1.6ch] align-baseline" />}
            </span>
            <span className="text-[15px] text-on-surface-variant">
              {online === 1 ? 'person on the site right now' : 'people on the site right now'}
            </span>
          </div>

          <p className="mt-3.5 font-mono text-[12.5px] leading-relaxed text-faint">
            from{' '}
            <span className="tnum text-on-surface-variant">{pulse?.online_countries ?? 0}</span>{' '}
            {pulse?.online_countries === 1 ? 'country' : 'countries'}
            <span className="mx-2 text-hair-strong">·</span>
            <span className="tnum text-on-surface-variant">{full(pulse?.total_visits ?? 0)}</span>{' '}
            visits all-time
            {pulse?.since && <> since {shortDate(pulse.since)}</>}
          </p>

          <LiveFeed pulse={pulse} fetchedAt={pulseAt.current} dead={!!dead} />

          <div className="mt-5 border-t border-hair pt-4">
            <p className="label mb-3">visitors · {range.short} · by country</p>
            {chips.length === 0 ? (
              <p className="text-[12px] text-faint">
                {stats ? 'no visits recorded in this range yet.' : 'loading…'}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {chips.map((c) => (
                  <span key={c.cc} className="chip !gap-2 !py-1 tnum">
                    <Flag cc={c.cc} />
                    <span className="uppercase">{c.cc}</span>
                    <span className="font-semibold text-on-surface">{full(c.visits)}</span>
                  </span>
                ))}
                {countryChips.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setAllCountries((v) => !v)}
                    className="font-mono text-[11px] text-faint underline decoration-hair-strong underline-offset-4 hover:text-on-surface"
                  >
                    {allCountries ? 'show fewer' : `+ ${countryChips.length - 6} more`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {dead && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hair bg-card px-4 py-3.5">
          <p className="font-mono text-[12px] text-on-surface-variant">
            The live feed is not answering right now. The numbers are still being collected —
            this page just cannot read them this second.
          </p>
          <button
            type="button"
            onClick={() => loadStats(days)}
            className="btn-ghost !py-1.5 !text-[12px]"
          >
            Try again
          </button>
        </div>
      )}

      {/* ================= range filter ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-hair py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label mr-1">range</span>
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              onClick={() => setDays(r.days)}
              aria-pressed={days === r.days}
              className={days === r.days ? 'chip chip-on' : 'chip'}
            >
              {r.label}
            </button>
          ))}
        </div>
        <Freshness at={pulseAt.current} stale={!!pulseError} />
      </div>

      {/* ================= stat tiles ================= */}
      <Refetching busy={busy}>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hair bg-hair sm:grid-cols-3 lg:grid-cols-6">
          <StatTile label={`page views · ${range.short}`} value={full(stats?.visits ?? 0)} />
          <StatTile label={`sessions · ${range.short}`} value={full(stats?.sessions ?? 0)} />
          <StatTile
            label="engaged sessions"
            value={full(stats?.engaged_sessions ?? 0)}
            sub="2nd page, or still there at 30s"
            accent
          />
          <StatTile label="countries" value={full(stats?.countries_count ?? 0)} />
          <StatTile
            label="pages / session"
            value={stats?.pages_per_session ? String(stats.pages_per_session) : '—'}
          />
          <StatTile
            label="peak"
            value={full(stats?.peak ?? 0)}
            sub={
              stats
                ? `views in one ${stats.bucket === 'day' ? 'day' : stats.bucket === '6h' ? '6h block' : 'hour'}`
                : undefined
            }
          />
        </div>
      </Refetching>

      {/* ================= charts ================= */}
      <Refetching busy={busy}>
        <div className="flex flex-col gap-4">
          <Card
            title={`traffic · last ${range.label}`}
            hint={
              stats
                ? `${stats.bucket === 'day' ? 'daily' : stats.bucket === '6h' ? '6-hour' : 'hourly'} buckets, in your timezone`
                : undefined
            }
          >
            {seriesPoints.length ? (
              <ColumnChart points={seriesPoints} aName="page views" bName="sessions" height={230} />
            ) : (
              <Empty>nothing recorded in this range yet</Empty>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={`visitors by country · ${range.short}`} hint="page views, top 12">
              {countryRows.length ? (
                <BarRows rows={countryRows} unit="visits" total={stats?.visits} />
              ) : (
                <Empty>no countries recorded yet</Empty>
              )}
            </Card>

            <Card title={`top pages · ${range.short}`} hint="page views, top 12">
              {pageRows.length ? (
                <BarRows rows={pageRows} unit="visits" total={stats?.visits} />
              ) : (
                <Empty>no pages recorded yet</Empty>
              )}
            </Card>
          </div>
        </div>
      </Refetching>
    </div>
  );
}

/** One corner bracket of the live console frame. */
function Bracket({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute h-3.5 w-3.5 border-l border-t border-primary/45 ${className}`}
    />
  );
}

/* ==========================================================================
   Live feed — isolated so its per-second re-render doesn't touch the charts.
   ========================================================================== */

function LiveFeed({
  pulse,
  fetchedAt,
  dead,
}: {
  pulse: Pulse | null;
  fetchedAt: number;
  dead: boolean;
}) {
  useTick(1000);
  const drift = fetchedAt ? (Date.now() - fetchedAt) / 1000 : 0;
  const rows = pulse?.feed ?? [];

  return (
    <ul className="mt-5 flex flex-col gap-2.5 border-t border-hair pt-4">
      {rows.length === 0 && (
        <li className="font-mono text-[12.5px] leading-relaxed text-faint">
          {dead
            ? 'the feed is unreachable this second — reconnecting.'
            : pulse
              ? 'nobody is reading anything right this second. the globe still shows where people have been.'
              : 'connecting to the live feed…'}
        </li>
      )}
      {rows.slice(0, 6).map((r) => (
        <li key={r.key} className="flex items-baseline gap-2 font-mono text-[12.5px]">
          {r.cc ? <Flag cc={r.cc} /> : <span className="h-3 w-4 shrink-0 rounded-[2px] bg-hair" />}
          {/* wraps on narrow screens rather than eliding the path to "is …" */}
          <span className="min-w-0 flex-1 break-words text-faint sm:truncate">
            someone in <span className="text-on-surface">{whereFrom(r.cc)}</span> is reading{' '}
            <a href={r.path} className="text-on-surface hover:text-primary hover:underline">
              {r.path}
            </a>
          </span>
          <span className="tnum shrink-0 text-faint">{ago(r.ago + drift)} ago</span>
        </li>
      ))}
    </ul>
  );
}

function Freshness({ at, stale }: { at: number; stale: boolean }) {
  useTick(1000);
  const secs = at ? Math.round((Date.now() - at) / 1000) : null;
  return (
    <p className="flex items-center gap-2 font-mono text-[11px] text-faint">
      <span
        className={`pulse-dot h-1.5 w-1.5 rounded-full ${stale ? 'bg-wounded' : 'bg-primary'}`}
      />
      {stale
        ? 'reconnecting…'
        : secs == null
          ? 'connecting…'
          : `updated ${secs}s ago`}
    </p>
  );
}

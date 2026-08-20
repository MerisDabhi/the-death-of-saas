import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe from './Globe';
import {
  BarRows,
  Card,
  ColumnChart,
  Empty,
  Refetching,
  StackedBar,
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

  const refRows: BarRow[] = useMemo(
    () =>
      (stats?.referrers ?? []).slice(0, 10).map((r) => ({
        key: r.host,
        name: r.host,
        label: <span className="truncate">{r.host}</span>,
        value: r.sessions,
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

  const hourPoints: ColumnPoint[] = useMemo(
    () =>
      (stats?.hours ?? []).map((h) => ({
        key: String(h.h),
        tick: h.h % 4 === 0 ? String(h.h).padStart(2, '0') : '',
        tip: `${String(h.h).padStart(2, '0')}:00–${String((h.h + 1) % 24).padStart(2, '0')}:00 UTC`,
        a: h.n,
      })),
    [stats],
  );

  const ambient = useMemo(
    () => (stats?.countries ?? []).slice(0, 40).map((c) => ({ cc: c.cc, n: c.visits })),
    [stats],
  );

  const online = pulse?.online ?? 0;
  const countryChips = stats?.countries ?? [];
  const chips = allCountries ? countryChips : countryChips.slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      {/* ---------- strip ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-hair pb-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-on-surface-variant">
          <span className="flex items-center gap-1.5 text-primary">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-primary" />
            live
          </span>
          <span className="text-faint">·</span>
          <span>who&rsquo;s on the site right now</span>
          <span className="hidden text-faint sm:inline">·</span>
          <span className="hidden text-faint sm:inline">public, because why not</span>
        </div>
        <p className="font-mono text-[11px] text-faint">
          country-level only, nobody is identifiable
        </p>
      </div>

      {(pulseError || statsError) && (
        <p className="rounded-lg border border-killed/40 bg-killed/10 px-3 py-2 font-mono text-[12px] text-killed">
          {pulseError ?? statsError}
        </p>
      )}

      {/* ---------- hero: globe + right column ---------- */}
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:gap-10">
        <div>
          <Globe live={pulse?.points ?? []} ambient={ambient} />
          <div className="mt-3 flex items-center justify-center gap-4 font-mono text-[10.5px] text-faint">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" />
              on the site now
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-faint" />
              seen in the last {range.label}
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {/* the one hero figure on this page */}
            <span className="font-display text-[clamp(3rem,7vw,4.5rem)] font-bold leading-none text-on-surface">
              {pulse ? full(online) : '—'}
            </span>
            <span className="text-[15px] text-on-surface-variant">
              {online === 1 ? 'person on the site right now' : 'people on the site right now'}
            </span>
          </div>

          <p className="mt-3 font-mono text-[12.5px] text-faint">
            from{' '}
            <span className="tnum text-on-surface-variant">{pulse?.online_countries ?? 0}</span>{' '}
            {pulse?.online_countries === 1 ? 'country' : 'countries'}
            <span className="mx-2">·</span>
            <span className="tnum text-on-surface-variant">{full(pulse?.total_visits ?? 0)}</span>{' '}
            visits
            {pulse?.since && <> since {shortDate(pulse.since)}</>}
          </p>

          <LiveFeed pulse={pulse} fetchedAt={pulseAt.current} />

          <div className="mt-5 border-t border-hair pt-4">
            <p className="label mb-3">
              visitors · {range.short} · by country
            </p>
            {chips.length === 0 ? (
              <p className="text-[12px] text-faint">no visits recorded in this range yet.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {chips.map((c) => (
                  <span key={c.cc} className="chip !gap-2 !py-1 tnum">
                    <Flag cc={c.cc} />
                    <span className="uppercase">{c.cc}</span>
                    <span className="font-semibold text-on-surface">{full(c.visits)}</span>
                  </span>
                ))}
                {countryChips.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setAllCountries((v) => !v)}
                    className="font-mono text-[11px] text-faint underline decoration-hair-strong underline-offset-4 hover:text-on-surface"
                  >
                    {allCountries ? 'show fewer' : `+ ${countryChips.length - 5} more`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ---------- filter row: scopes everything below it ---------- */}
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
        <Freshness at={pulseAt.current} />
      </div>

      {/* ---------- stat tiles ---------- */}
      <Refetching busy={busy}>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hair bg-hair sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label={`visits · ${range.short}`} value={full(stats?.visits ?? 0)} />
          <StatTile label={`sessions · ${range.short}`} value={full(stats?.sessions ?? 0)} />
          <StatTile label="countries" value={full(stats?.countries_count ?? 0)} />
          <StatTile
            label="pages / session"
            value={stats?.pages_per_session ? String(stats.pages_per_session) : '—'}
          />
          <StatTile
            label="single-page sessions"
            value={stats ? `${stats.bounce_rate}%` : '—'}
            sub="left after one page"
          />
        </div>
      </Refetching>

      {/* ---------- charts ---------- */}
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

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={`where they came from · ${range.short}`} hint="sessions by referrer">
              {refRows.length ? (
                <BarRows rows={refRows} unit="sessions" total={stats?.sessions} />
              ) : (
                <Empty>no referrers recorded yet</Empty>
              )}
            </Card>

            <Card title={`hour of day · ${range.short}`} hint="page views by UTC hour">
              {hourPoints.length ? (
                <ColumnChart points={hourPoints} aName="page views" height={210} />
              ) : (
                <Empty>no visits recorded yet</Empty>
              )}
            </Card>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card title="devices" hint={`sessions · ${range.short}`}>
              <StackedBar
                parts={(stats?.devices ?? []).map((d) => ({ key: d.k, label: d.k, n: d.n }))}
                unit="sessions"
              />
            </Card>
            <Card title="browsers" hint={`sessions · ${range.short}`}>
              <StackedBar
                parts={(stats?.browsers ?? []).map((d) => ({ key: d.k, label: d.k, n: d.n }))}
                unit="sessions"
              />
            </Card>
            <Card title="operating systems" hint={`sessions · ${range.short}`}>
              <StackedBar
                parts={(stats?.os ?? []).map((d) => ({ key: d.k, label: d.k, n: d.n }))}
                unit="sessions"
              />
            </Card>
            <Card title="languages" hint={`sessions · ${range.short}`}>
              <StackedBar
                parts={(stats?.languages ?? []).map((d) => ({ key: d.k, label: d.k, n: d.n }))}
                unit="sessions"
              />
            </Card>
          </div>
        </div>
      </Refetching>

      {/* ---------- how this works ---------- */}
      <section className="card p-5">
        <h2 className="label mb-3">how this page works</h2>
        <div className="grid gap-4 text-[12.5px] leading-relaxed text-on-surface-variant sm:grid-cols-2">
          <p>
            Every page on this site posts a page view to a small first-party endpoint. That
            endpoint reads the request&rsquo;s IP address, turns it into a two-letter country
            code, and <strong className="text-on-surface">throws the IP away</strong> — it is
            never written down, logged, or sent anywhere. Nothing here is shared with an
            analytics vendor.
          </p>
          <p>
            The only identifier is a random id kept in the tab&rsquo;s{' '}
            <code className="text-on-surface">sessionStorage</code>. It dies when the tab closes,
            so there is no cookie, no cross-site tracking, and no way to recognise anyone on a
            second visit. Visitors who send{' '}
            <code className="text-on-surface">Do Not Track</code> are not counted at all, and
            known crawlers are dropped.
          </p>
          <p>
            The globe plots each country at its geographic{' '}
            <strong className="text-on-surface">centroid</strong>, not at anyone&rsquo;s
            location — a dot over Kansas means &ldquo;the United States&rdquo;, nothing more.
            Land is sampled from Natural Earth; flags are real flag artwork.
          </p>
          <p>
            The numbers refresh every {PULSE_MS / 1000} seconds for the live figures and every{' '}
            {STATS_MS / 1000} seconds for the range charts. Everything you see is aggregated by
            the database before it leaves it — the raw rows are not readable from this page.
          </p>
        </div>
      </section>
    </div>
  );
}

/* ==========================================================================
   Live feed — isolated so its per-second re-render doesn't touch the charts.
   ========================================================================== */

function LiveFeed({ pulse, fetchedAt }: { pulse: Pulse | null; fetchedAt: number }) {
  useTick(1000);
  const drift = fetchedAt ? (Date.now() - fetchedAt) / 1000 : 0;
  const rows = pulse?.feed ?? [];

  return (
    <ul className="mt-5 flex flex-col gap-2.5 border-t border-hair pt-4">
      {rows.length === 0 && (
        <li className="font-mono text-[12.5px] text-faint">
          {pulse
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

function Freshness({ at }: { at: number }) {
  useTick(1000);
  const secs = at ? Math.round((Date.now() - at) / 1000) : null;
  return (
    <p className="flex items-center gap-2 font-mono text-[11px] text-faint">
      <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-primary" />
      {secs == null ? 'connecting…' : `updated ${secs}s ago`}
    </p>
  );
}

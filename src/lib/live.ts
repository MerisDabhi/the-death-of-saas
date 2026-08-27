import { supabase } from './supabase';

/* ==========================================================================
   Types — mirror the jsonb shapes returned by live_pulse() / live_stats().
   ========================================================================== */

export interface FeedRow {
  cc: string | null;
  path: string;
  /** seconds since that visitor's last page view */
  ago: number;
  /** short opaque per-session token, used only as a React key */
  key: string;
}

export interface Pulse {
  server_time: string;
  online: number;
  online_countries: number;
  total_visits: number;
  total_sessions: number;
  since: string | null;
  visits_today: number;
  sessions_today: number;
  visits_hour: number;
  sessions_hour: number;
  feed: FeedRow[];
  points: { cc: string; n: number }[];
}

export type Bucket = 'hour' | '6h' | 'day';

export interface Stats {
  days: number;
  bucket: Bucket;
  from: string;
  to: string;
  visits: number;
  sessions: number;
  countries_count: number;
  pages_per_session: number | null;
  bounce_rate: number;
  /** sessions that opened a second page or were still there for the 30s heartbeat */
  engaged_sessions: number;
  engaged_visits: number;
  /** busiest single bucket in the range */
  peak: number;
  series: { t: string; visits: number; s: number }[];
  countries: { cc: string; visits: number; sessions: number }[];
  pages: { path: string; visits: number; sessions: number }[];
  referrers: { host: string; sessions: number }[];
  devices: { k: string; n: number }[];
  browsers: { k: string; n: number }[];
  os: { k: string; n: number }[];
  languages: { k: string; n: number }[];
  hours: { h: number; n: number }[];
}

/* ==========================================================================
   Fetchers — the only read surface. Both RPCs are security-definer and return
   aggregates; the raw visitor rows are not readable with the anon key.
   ========================================================================== */

export async function fetchPulse(): Promise<Pulse> {
  const { data, error } = await supabase.rpc('live_pulse');
  if (error) throw error;
  return data as Pulse;
}

export async function fetchStats(days: number): Promise<Stats> {
  const { data, error } = await supabase.rpc('live_stats', { p_days: days });
  if (error) throw error;
  return data as Stats;
}

/* ==========================================================================
   Formatting
   ========================================================================== */

/** Real flag artwork, not emoji — Windows has no colour flag glyphs at all. */
export function flagUrl(cc: string, w: 20 | 40 | 80 = 40): string {
  return `https://flagcdn.com/w${w}/${cc.toLowerCase()}.png`;
}

export function full(n: number): string {
  return n.toLocaleString('en-US');
}

/** "31s" / "4m" / "2h" / "3d" — the live feed's age column. */
export function ago(seconds: number): string {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 172800) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "29 jul" — matches the lowercase archive voice used across the site. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Axis tick for a series bucket, in the reader's own timezone. */
export function bucketLabel(iso: string, bucket: Bucket): string {
  const d = new Date(iso);
  if (bucket === 'day') return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  const h = d.getHours();
  return `${String(h).padStart(2, '0')}:00`;
}

/** Full tooltip heading for a bucket, e.g. "20 aug, 14:00–15:00". */
export function bucketRange(iso: string, bucket: Bucket): string {
  const d = new Date(iso);
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (bucket === 'day') return day;
  const hours = bucket === 'hour' ? 1 : 6;
  const end = new Date(d.getTime() + hours * 3600_000);
  const hh = (x: Date) => `${String(x.getHours()).padStart(2, '0')}:00`;
  return `${day}, ${hh(d)}–${hh(end)}`;
}

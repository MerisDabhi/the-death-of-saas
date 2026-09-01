import { supabase } from './supabase';
import { APPS, type App, type Verdict, type Company } from '../data/apps';
import { EXTRA_APPS } from '../data/apps-extra';

interface Row {
  slug: string;
  name: string;
  initial: string;
  logo_bg: string;
  category: string;
  category_icon: string;
  category_color: string;
  company: Company;
  price: number;
  verdict: Verdict;
  threat: string;
  launch_date: string;
  votes: number;
  tagline: string;
  backstory: string;
  source_url: string | null;
  domain: string | null;
  /** optional hand-written verdict reason; absent until the column is added */
  verdict_reason?: string | null;
  alternatives: App['alternatives'];
}

function mapRow(r: Row): App {
  return {
    slug: r.slug,
    name: r.name,
    initial: r.initial,
    logoBg: r.logo_bg,
    category: r.category,
    categoryIcon: r.category_icon,
    categoryColor: r.category_color,
    company: r.company,
    price: r.price,
    verdict: r.verdict,
    threat: r.threat,
    date: r.launch_date,
    votes: r.votes,
    tagline: r.tagline,
    backstory: r.backstory,
    alternatives: r.alternatives ?? [],
    domain: r.domain,
    sourceUrl: r.source_url,
    reason: r.verdict_reason ?? null,
  };
}

/** Bundled dataset used when Supabase is unreachable at build time. */
export const FALLBACK_APPS: App[] = [...APPS, ...EXTRA_APPS];

let cache: App[] | null = null;

/**
 * All tracked tools, most-voted first. Fetched once at build time.
 * If Supabase is unreachable (offline build, missing env, network egress rules)
 * we fall back to the bundled dataset instead of failing the whole build.
 */
export async function getApps(): Promise<App[]> {
  if (cache) return cache;

  try {
    const rows: Row[] = [];
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from('apps')
        .select('*')
        .order('votes', { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      const batch = (data ?? []) as Row[];
      rows.push(...batch);
      if (batch.length < PAGE) break;
    }
    if (!rows.length) throw new Error('apps table returned no rows');
    cache = rows.map(mapRow);
    return cache;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `[db] Supabase unavailable (${msg}) — falling back to the bundled dataset (${FALLBACK_APPS.length} apps).`
    );
    cache = dedupe(FALLBACK_APPS).sort((a, b) => b.votes - a.votes);
    return cache;
  }
}

function dedupe(list: App[]): App[] {
  const seen = new Set<string>();
  const out: App[] = [];
  for (const a of list) {
    if (seen.has(a.slug)) continue;
    seen.add(a.slug);
    out.push(a);
  }
  return out;
}

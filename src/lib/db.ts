import { supabase } from './supabase';
import type { App, Verdict, Company } from '../data/apps';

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
  };
}

/** All tracked tools, most-voted first. Fetched at build time (and per-request in dev). */
export async function getApps(): Promise<App[]> {
  const { data, error } = await supabase
    .from('apps')
    .select('*')
    .order('votes', { ascending: false });
  if (error) throw new Error(`Failed to load apps: ${error.message}`);
  return (data as Row[]).map(mapRow);
}

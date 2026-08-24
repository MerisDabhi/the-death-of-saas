// Export working sets for the content sub-agents.
import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n').filter((l) => l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const supabase = createClient(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_ANON_KEY);

const { data, error } = await supabase
  .from('apps')
  .select('slug,name,category,company,verdict,price,threat,launch_date,domain,tagline,backstory,alternatives')
  .order('name');
if (error) throw error;

const thin = data.filter((a) => !a.backstory || a.backstory.length < 200)
  .map((a) => ({
    slug: a.slug, name: a.name, category: a.category, company: a.company,
    verdict: a.verdict, price: a.price, threat: a.threat, date: a.launch_date,
    domain: a.domain, tagline: a.tagline,
    current_backstory: a.backstory, n_alts: (a.alternatives || []).length,
  }));

// dedup reference: everything already tracked
const existing = data.map((a) => ({ slug: a.slug, name: a.name, domain: a.domain }));

writeFileSync(new URL('../.tmpcount/thin-apps.json', import.meta.url), JSON.stringify(thin, null, 2));
writeFileSync(new URL('../.tmpcount/existing.json', import.meta.url), JSON.stringify(existing, null, 2));

// split thin into N batches for parallel agents
const N = 5;
const batches = Array.from({ length: N }, () => []);
thin.forEach((a, i) => batches[i % N].push(a));
batches.forEach((b, i) =>
  writeFileSync(new URL(`../.tmpcount/thin-batch-${i + 1}.json`, import.meta.url), JSON.stringify(b, null, 2))
);

console.log(`thin: ${thin.length}, existing: ${existing.length}, batches of ~${Math.ceil(thin.length / N)}`);
console.log('categories present:', [...new Set(data.map((a) => a.category))].sort().join(', '));
console.log('companies allowed:', [...new Set(data.map((a) => a.company))].sort().join(', '));

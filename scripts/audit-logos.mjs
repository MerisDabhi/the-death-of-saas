// One-off audit: which app domains actually produce a usable favicon?
// Checks the DuckDuckGo ip3 source first, then the Google favicon fallback,
// exactly matching logoUrl()/logoFallbackUrl() in src/data/apps.ts.
import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const supabase = createClient(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_ANON_KEY);

function host(domain) {
  if (!domain) return null;
  return domain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].toLowerCase() || null;
}
const ddg = (h) => `https://icons.duckduckgo.com/ip3/${h}.ico`;
const goog = (h) => `https://www.google.com/s2/favicons?sz=128&domain=${h}`;

async function ok(url, { minBytes = 100 } = {}) {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length >= minBytes;
  } catch {
    return false;
  }
}

const { data, error } = await supabase.from('apps').select('slug,name,domain').order('slug');
if (error) throw error;
console.error(`Checking ${data.length} apps...`);

const results = [];
let n = 0;
const CONC = 12;
async function worker(queue) {
  for (const app of queue) {
    const h = host(app.domain);
    let ddgOk = false, googOk = false;
    if (h) {
      ddgOk = await ok(ddg(h));
      // Google returns a generic globe (~most 1-2KB) even for unknown domains,
      // so it's a weak signal — but a total failure means no logo at all.
      googOk = await ok(goog(h), { minBytes: 300 });
    }
    results.push({ slug: app.slug, name: app.name, domain: app.domain, host: h, ddgOk, googOk, any: ddgOk || googOk });
    n++;
    if (n % 50 === 0) console.error(`  ${n}/${data.length}`);
  }
}
const chunks = Array.from({ length: CONC }, (_, i) => data.filter((_, idx) => idx % CONC === i));
await Promise.all(chunks.map(worker));

results.sort((a, b) => a.slug.localeCompare(b.slug));
const noDdg = results.filter((r) => !r.ddgOk);
const none = results.filter((r) => !r.any);

writeFileSync(new URL('../.tmpcount/logo-audit.json', import.meta.url), JSON.stringify(results, null, 2));
console.error(`\n=== DONE ===`);
console.error(`Total: ${results.length}`);
console.error(`DuckDuckGo fails: ${noDdg.length}`);
console.error(`No logo at all (both fail): ${none.length}`);
console.error(`\n--- No DuckDuckGo logo (${noDdg.length}) ---`);
for (const r of noDdg) console.error(`${r.ddgOk ? ' ' : 'D'}${r.googOk ? ' ' : 'G'}  ${r.slug}  (${r.host})`);

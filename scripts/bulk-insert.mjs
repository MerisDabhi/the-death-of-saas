// Throwaway seeding script. Requires a temporary anon-insert policy on `apps`
// (create it before running, drop it immediately after).
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n').filter((l) => l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const sb = createClient(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_ANON_KEY);

const CATS = {
  Writing: ['edit_document', '#5b8def'], 'AI Assistants': ['robot_2', '#c084fc'], 'Dev Tools': ['code', '#38bdf8'],
  Marketing: ['campaign', '#f472b6'], CRM: ['contacts', '#818cf8'], Scheduling: ['calendar_month', '#2dd4bf'],
  Design: ['palette', '#a78bfa'], Video: ['videocam', '#fb7185'], 'Voice & Audio': ['graphic_eq', '#fb923c'],
  'Data & BI': ['monitoring', '#94a3b8'], Support: ['support_agent', '#34d399'], Search: ['search', '#d6b06a'],
  Productivity: ['checklist', '#4ade80'], Legal: ['gavel', '#a3a3a3'], Automation: ['account_tree', '#f97316'],
  'Social Media': ['share', '#60a5fa'], SEO: ['trending_up', '#4ade80'], Email: ['mail', '#f9a8d4'],
  Finance: ['payments', '#2dd4bf'], Forms: ['ballot', '#c4b5a0'], Education: ['school', '#93c5fd'],
  'Stock Media': ['photo_library', '#e879f9'], 'Website Builders': ['language', '#38bdf8'],
  'Project Mgmt': ['view_kanban', '#a1a1aa'], 'HR & Recruiting': ['badge', '#fbbf24'], Analytics: ['insights', '#7dd3fc'],
  Security: ['shield', '#f87171'], Sales: ['trending_up', '#facc15'], Translation: ['translate', '#5eead4'],
  Health: ['health_and_safety', '#86efac'], 'Real Estate': ['home_work', '#d8b4fe'], 'E-commerce': ['shopping_bag', '#fdba74'],
  'Notes & Knowledge': ['menu_book', '#bef264'], Music: ['music_note', '#f0abfc'], Gaming: ['sports_esports', '#a5b4fc'],
  Research: ['science', '#67e8f9'],
};

function host(d) {
  if (!d) return null;
  return String(d).trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].toLowerCase() || null;
}
const validAlt = (a) => a && typeof a.name === 'string' && a.name.trim() && /^https?:\/\/.+\..+/.test(a.url || '') && typeof a.note === 'string';

// Load, validate against the current live DB (fresh, not the stale export),
// dedupe within the incoming set, and check every logo before inserting.
const existingSlug = new Set(), existingName = new Set(), existingDom = new Set();
{
  let from = 0;
  for (;;) {
    const { data, error } = await sb.from('apps').select('slug,name,domain').range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data) { existingSlug.add(r.slug); existingName.add(r.name.trim().toLowerCase()); existingDom.add(host(r.domain)); }
    if (data.length < 1000) break;
    from += 1000;
  }
}
console.error(`live DB has ${existingSlug.size} apps`);

const files = process.argv.slice(2);
if (!files.length) throw new Error('usage: node bulk-insert.mjs <file1.json> [file2.json] ...');

const incoming = [];
for (const f of files) {
  const arr = JSON.parse(readFileSync(f, 'utf8'));
  incoming.push(...arr);
}
console.error(`loaded ${incoming.length} candidates`);

const seenSlug = new Set(), seenName = new Set(), seenDom = new Set();
const good = [], dropped = [];
for (const a of incoming) {
  const bad = [];
  const slug = (a.slug || '').trim();
  const name = (a.name || '').trim();
  const h = host(a.domain);
  const nameKey = name.toLowerCase();

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) bad.push('bad slug');
  else if (existingSlug.has(slug)) bad.push('slug exists');
  else if (seenSlug.has(slug)) bad.push('slug dup');
  if (!name) bad.push('no name');
  else if (existingName.has(nameKey)) bad.push('name exists');
  else if (seenName.has(nameKey)) bad.push('name dup');
  if (!h) bad.push('bad domain');
  else if (existingDom.has(h)) bad.push(`domain exists (${h})`);
  else if (seenDom.has(h)) bad.push(`domain dup (${h})`);
  if (!CATS[a.category]) bad.push(`bad category ${a.category}`);
  if (!['OpenAI', 'Anthropic', 'Google', 'Microsoft', 'Meta', 'xAI'].includes(a.company)) bad.push('bad company');
  if (!['KILLED', 'WOUNDED', 'SURVIVED'].includes(a.verdict)) bad.push('bad verdict');
  if (!Number.isInteger(a.price) || a.price < 0) bad.push('bad price');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) bad.push('bad date');
  if (!a.tagline || a.tagline.length > 140) bad.push('bad tagline');
  if (!a.backstory || a.backstory.length < 200) bad.push('short backstory');
  const alts = (a.alternatives || []).filter(validAlt);
  if (alts.length < 2) bad.push(`${alts.length} alts`);

  if (bad.length) { dropped.push({ slug: slug || '(none)', name, why: bad.join('; ') }); continue; }
  seenSlug.add(slug); seenName.add(nameKey); seenDom.add(h);
  good.push({ ...a, slug, name, _host: h, _alts: alts.slice(0, 3) });
}
console.error(`valid: ${good.length}, dropped: ${dropped.length}`);
dropped.forEach((d) => console.error(`  DROP ${d.slug} (${d.name}) - ${d.why}`));

async function ok(url, min) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
      if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length >= min) return true; }
      if (r.status === 404) return false;
    } catch {}
    await new Promise((s) => setTimeout(s, 300));
  }
  return false;
}
async function logoResolves(domain) {
  const h = host(domain);
  if (!h) return false;
  if (await ok(`https://icons.duckduckgo.com/ip3/${h}.ico`, 100)) return true;
  if (await ok(`https://www.google.com/s2/favicons?sz=128&domain=${h}`, 100)) return true;
  if (await ok(`https://icon.horse/icon/${h}`, 200)) return true;
  return false;
}

console.error(`auditing ${good.length} logos...`);
const CONC = 12;
const chunks = Array.from({ length: CONC }, (_, i) => good.filter((_, idx) => idx % CONC === i));
let done = 0;
await Promise.all(chunks.map(async (c) => { for (const a of c) { a._logo = await logoResolves(a.domain); if (++done % 40 === 0) console.error(`  ${done}/${good.length}`); } }));
const final = good.filter((a) => a._logo);
console.error(`logo OK: ${final.length}, logo FAIL: ${good.length - final.length}`);
good.filter((a) => !a._logo).forEach((a) => console.error(`  NO LOGO: ${a.slug} (${a._host})`));

const rows = final.map((a) => {
  const [icon, color] = CATS[a.category];
  return {
    slug: a.slug, name: a.name, initial: a.name[0].toUpperCase(), logo_bg: '#1d2a3a',
    category: a.category, category_icon: icon, category_color: color, company: a.company,
    price: a.price, verdict: a.verdict, threat: a.threat, launch_date: a.date, votes: 0,
    tagline: a.tagline, backstory: a.backstory, alternatives: a._alts, domain: a._host, source_url: null,
  };
});

console.error(`\ninserting ${rows.length} rows in batches of 50...`);
let inserted = 0;
for (let i = 0; i < rows.length; i += 50) {
  const batch = rows.slice(i, i + 50);
  const { error, count } = await sb.from('apps').insert(batch, { count: 'exact' });
  if (error) { console.error(`INSERT FAILED at offset ${i}:`, error.message); process.exit(1); }
  inserted += batch.length;
  console.error(`  inserted ${inserted}/${rows.length}`);
}
console.error(`\nDONE — ${inserted} rows inserted.`);

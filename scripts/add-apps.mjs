// Validate a batch of researched apps, verify every logo resolves, and emit
// INSERT statements. Usage: node scripts/add-apps.mjs
//
// Drops anything that is malformed, duplicates an existing row (slug / name /
// domain), collides with another new row, or whose domain cannot produce a
// favicon from any of the three sources the site uses.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const tmp = (p) => new URL('../.tmpcount/' + p, import.meta.url);

// category -> [material icon, hex], copied from src/data/apps.ts CATEGORIES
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
const COMPANIES = ['OpenAI', 'Anthropic', 'Google', 'Microsoft', 'Meta', 'xAI'];
const VERDICTS = ['KILLED', 'WOUNDED', 'SURVIVED'];

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const qJson = (o) => "'" + JSON.stringify(o).replace(/'/g, "''") + "'::jsonb";

function host(d) {
  if (!d) return null;
  return String(d).trim().replace(/^https?:\/\//, '').replace(/^www\./, '')
    .split('/')[0].split('?')[0].toLowerCase() || null;
}

async function ok(url, min) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        const b = Buffer.from(await r.arrayBuffer());
        if (b.length >= min) return true;
      }
      if (r.status === 404) return false;
    } catch { /* retry */ }
    await new Promise((s) => setTimeout(s, 300));
  }
  return false;
}

/** Same three sources as logoSources() in src/data/apps.ts. */
async function logoResolves(domain) {
  const h = host(domain);
  if (!h) return false;
  if (await ok(`https://icons.duckduckgo.com/ip3/${h}.ico`, 100)) return true;
  if (await ok(`https://www.google.com/s2/favicons?sz=128&domain=${h}`, 100)) return true;
  if (await ok(`https://icon.horse/icon/${h}`, 200)) return true;
  return false;
}

const validAlt = (a) =>
  a && typeof a.name === 'string' && a.name.trim() &&
  /^https?:\/\/.+\..+/.test(a.url || '') &&
  typeof a.note === 'string';

// ---------------------------------------------------------------- load
const existing = JSON.parse(readFileSync(tmp('existing-apps.json'), 'utf8'));
const exSlug = new Set(existing.map((e) => e.slug));
const exName = new Set(existing.map((e) => e.name.trim().toLowerCase()));
const exDom = new Set(existing.map((e) => host(e.domain)));

const incoming = [];
for (let i = 1; i <= 5; i++) {
  const f = tmp(`new-batch-${i}.json`);
  if (!existsSync(f)) { console.error(`!! MISSING batch ${i}`); continue; }
  let arr;
  try { arr = JSON.parse(readFileSync(f, 'utf8')); }
  catch (e) { console.error(`!! batch ${i} is not valid JSON: ${e.message}`); continue; }
  if (!Array.isArray(arr)) { console.error(`!! batch ${i} is not an array`); continue; }
  arr.forEach((a) => incoming.push({ ...a, _batch: i }));
}
console.error(`loaded ${incoming.length} candidates from batches`);

// ------------------------------------------------------------ validate
const seenSlug = new Set(), seenName = new Set(), seenDom = new Set();
const good = [], dropped = [];

for (const a of incoming) {
  const bad = [];
  const slug = typeof a.slug === 'string' ? a.slug.trim() : '';
  const name = typeof a.name === 'string' ? a.name.trim() : '';
  const h = host(a.domain);
  const nameKey = name.toLowerCase();

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) bad.push('bad slug');
  else if (exSlug.has(slug)) bad.push('slug exists');
  else if (seenSlug.has(slug)) bad.push('slug dup in batch');

  if (!name) bad.push('no name');
  else if (exName.has(nameKey)) bad.push('name exists');
  else if (seenName.has(nameKey)) bad.push('name dup in batch');

  if (!h) bad.push('bad domain');
  else if (exDom.has(h)) bad.push(`domain exists (${h})`);
  else if (seenDom.has(h)) bad.push(`domain dup in batch (${h})`);

  if (!CATS[a.category]) bad.push(`bad category "${a.category}"`);
  if (!COMPANIES.includes(a.company)) bad.push(`bad company "${a.company}"`);
  if (!VERDICTS.includes(a.verdict)) bad.push('bad verdict');
  if (!Number.isInteger(a.price) || a.price < 0 || a.price > 100000) bad.push('bad price');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) bad.push('bad date');
  if (typeof a.threat !== 'string' || a.threat.trim().length < 10) bad.push('short threat');
  if (typeof a.tagline !== 'string' || !a.tagline.trim() || a.tagline.length > 130) bad.push('bad tagline');
  if (typeof a.backstory !== 'string' || a.backstory.length < 200) bad.push('short backstory');

  const alts = (a.alternatives || []).filter(validAlt);
  if (alts.length < 2) bad.push(`only ${alts.length} alts`);

  if (bad.length) { dropped.push({ slug: slug || '(none)', name, batch: a._batch, why: bad.join('; ') }); continue; }

  seenSlug.add(slug); seenName.add(nameKey); seenDom.add(h);
  good.push({ ...a, slug, name, _host: h, _alts: alts.slice(0, 3) });
}

console.error(`schema+dedup valid: ${good.length}, dropped: ${dropped.length}`);
for (const d of dropped) console.error(`  DROP [b${d.batch}] ${d.slug} (${d.name}) - ${d.why}`);

// --------------------------------------------------------- logo audit
console.error(`\nauditing ${good.length} logos...`);
const CONC = 12;
const chunks = Array.from({ length: CONC }, (_, i) => good.filter((_, idx) => idx % CONC === i));
let done = 0;
await Promise.all(chunks.map(async (c) => {
  for (const a of c) {
    a._logo = await logoResolves(a.domain);
    if (++done % 40 === 0) console.error(`  ${done}/${good.length}`);
  }
}));

const noLogo = good.filter((a) => !a._logo);
const final = good.filter((a) => a._logo);
console.error(`logo OK: ${final.length}, logo FAIL (dropped): ${noLogo.length}`);
for (const a of noLogo) console.error(`  NO LOGO: ${a.slug} (${a._host})`);

// -------------------------------------------------------------- emit
const sql = final.map((a) => {
  const [icon, color] = CATS[a.category];
  return `INSERT INTO apps (slug,name,initial,logo_bg,category,category_icon,category_color,company,price,verdict,threat,launch_date,votes,tagline,backstory,alternatives,domain,source_url) VALUES (` +
    [q(a.slug), q(a.name), q(a.name[0].toUpperCase()), q('#1d2a3a'), q(a.category), q(icon), q(color),
     q(a.company), a.price, q(a.verdict), q(a.threat), q(a.date), 0, q(a.tagline), q(a.backstory),
     qJson(a._alts), q(a._host), 'NULL'].join(',') +
    `) ON CONFLICT (slug) DO NOTHING;`;
});

writeFileSync(tmp('inserts-250.sql'), sql.join('\n'));

// split so each DB round trip stays a sane size
const PER = 50;
for (let i = 0; i * PER < sql.length; i++) {
  writeFileSync(tmp(`inserts-250-${i + 1}.sql`), sql.slice(i * PER, (i + 1) * PER).join('\n'));
}
console.error(`\nwrote ${sql.length} inserts -> .tmpcount/inserts-250.sql (+ ${Math.ceil(sql.length / PER)} chunks)`);

// spread report
const by = (k) => final.reduce((m, a) => ((m[a[k]] = (m[a[k]] || 0) + 1), m), {});
console.error('verdicts:', JSON.stringify(by('verdict')));
console.error('categories:', Object.entries(by('category')).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}:${v}`).join(', '));

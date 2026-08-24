// Validate sub-agent output + audit logos, then emit SQL for the DB.
// Usage:
//   node scripts/apply-content.mjs updates   -> writes .tmpcount/updates.sql (backstory+alternatives)
//   node scripts/apply-content.mjs inserts   -> audits new-apps logos, writes .tmpcount/inserts.sql
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const tmp = (p) => new URL('.tmpcount/' + p, ROOT);

// category name -> {icon, color}, copied from src/data/apps.ts CATEGORIES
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

function host(domain) {
  if (!domain) return null;
  return domain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].toLowerCase() || null;
}
async function ok(url, min) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
      if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length >= min) return true; }
      if (r.status === 404) return false; } catch {}
    await new Promise((s) => setTimeout(s, 300));
  }
  return false;
}
async function logoResolves(domain) {
  const h = host(domain); if (!h) return false;
  if (await ok(`https://icons.duckduckgo.com/ip3/${h}.ico`, 100)) return true;
  if (await ok(`https://www.google.com/s2/favicons?sz=128&domain=${h}`, 100)) return true;
  if (await ok(`https://icon.horse/icon/${h}`, 200)) return true;
  return false;
}
function validAlt(a) {
  return a && typeof a.name === 'string' && /^https?:\/\/.+\..+/.test(a.url || '') && typeof a.note === 'string';
}

const mode = process.argv[2];

if (mode === 'updates') {
  const rows = [];
  for (let i = 1; i <= 5; i++) {
    const f = tmp(`thin-out-${i}.json`);
    if (!existsSync(f)) { console.error(`MISSING ${f.pathname}`); continue; }
    const arr = JSON.parse(readFileSync(f, 'utf8'));
    for (const r of arr) rows.push(r);
  }
  const seen = new Set();
  const sql = [];
  let bad = 0;
  for (const r of rows) {
    if (!r.slug || seen.has(r.slug)) { bad++; continue; }
    if (!r.backstory || r.backstory.length < 180) { console.error('short backstory', r.slug, r.backstory?.length); bad++; continue; }
    const alts = (r.alternatives || []).filter(validAlt);
    if (alts.length < 2) { console.error('too few alts', r.slug, alts.length); bad++; continue; }
    seen.add(r.slug);
    sql.push(`UPDATE apps SET backstory=${q(r.backstory)}, alternatives=${qJson(alts)} WHERE slug=${q(r.slug)};`);
  }
  writeFileSync(tmp('updates.sql'), sql.join('\n'));
  console.error(`updates: ${sql.length} rows, ${bad} skipped -> .tmpcount/updates.sql`);
}

if (mode === 'inserts') {
  const arr = JSON.parse(readFileSync(tmp('new-apps.json'), 'utf8'));
  const existing = JSON.parse(readFileSync(tmp('existing.json'), 'utf8'));
  const exSlug = new Set(existing.map((e) => e.slug));
  const exName = new Set(existing.map((e) => e.name.toLowerCase()));
  const exDom = new Set(existing.map((e) => host(e.domain)));
  const seenSlug = new Set(), seenDom = new Set();
  const good = [], dropped = [];
  for (const a of arr) {
    const problems = [];
    if (!a.slug || exSlug.has(a.slug) || seenSlug.has(a.slug)) problems.push('dup/missing slug');
    if (!a.name || exName.has(a.name.toLowerCase())) problems.push('dup name');
    if (!CATS[a.category]) problems.push('bad category ' + a.category);
    if (!COMPANIES.includes(a.company)) problems.push('bad company ' + a.company);
    if (!VERDICTS.includes(a.verdict)) problems.push('bad verdict');
    if (typeof a.price !== 'number') problems.push('bad price');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) problems.push('bad date');
    const h = host(a.domain);
    if (!h) problems.push('bad domain');
    if (h && (exDom.has(h) || seenDom.has(h))) problems.push('dup domain ' + h);
    if (!a.backstory || a.backstory.length < 180) problems.push('short backstory');
    const alts = (a.alternatives || []).filter(validAlt);
    if (alts.length < 2) problems.push('too few alts');
    if (problems.length) { dropped.push({ slug: a.slug, problems }); continue; }
    a._alts = alts; a._host = h;
    seenSlug.add(a.slug); seenDom.add(h);
    good.push(a);
  }
  console.error(`schema-valid: ${good.length}, dropped: ${dropped.length}`);
  dropped.forEach((d) => console.error('  DROP', d.slug, '-', d.problems.join('; ')));

  // logo audit (concurrent)
  console.error('auditing logos...');
  const CONC = 10, logoBad = [];
  const chunks = Array.from({ length: CONC }, (_, i) => good.filter((_, idx) => idx % CONC === i));
  await Promise.all(chunks.map(async (c) => { for (const a of c) { a._logo = await logoResolves(a.domain); } }));
  const withLogo = good.filter((a) => { if (!a._logo) { logoBad.push(a.slug); return false; } return true; });
  console.error(`logo OK: ${withLogo.length}, logo FAIL (dropped): ${logoBad.length} ->`, logoBad.join(', '));

  const sql = [];
  for (const a of withLogo) {
    const [icon, color] = CATS[a.category];
    const initial = a.name[0].toUpperCase();
    const logoBg = '#1d2a3a';
    sql.push(
      `INSERT INTO apps (slug,name,initial,logo_bg,category,category_icon,category_color,company,price,verdict,threat,launch_date,votes,tagline,backstory,alternatives,domain,source_url) VALUES (` +
      [q(a.slug), q(a.name), q(initial), q(logoBg), q(a.category), q(icon), q(color), q(a.company),
       a.price, q(a.verdict), q(a.threat), q(a.date), 0, q(a.tagline), q(a.backstory), qJson(a._alts), q(a._host), 'NULL'].join(',') +
      `) ON CONFLICT (slug) DO NOTHING;`
    );
  }
  writeFileSync(tmp('inserts.sql'), sql.join('\n'));
  console.error(`inserts: ${sql.length} -> .tmpcount/inserts.sql`);
}

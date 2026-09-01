import type { APIRoute } from 'astro';
import { getApps } from '../lib/db';
import { VERDICT_META } from '../data/apps';
import { verdictCase } from '../lib/verdict';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = async ({ site }) => {
  const base = (site ?? new URL('https://thedeathofsaas.com')).href.replace(/\/$/, '');
  const apps = await getApps();

  // newest launches first — the "latest casualties"
  const items = [...apps]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 50)
    .map((a) => {
      const link = `${base}/app/${a.slug}`;
      const why = verdictCase(a);
      const desc = `Can AI replace it? ${VERDICT_META[a.verdict].label} — ${why.reason} ${why.action}. (${a.category}, $${a.price}/mo, threatened by ${a.company})`;
      return `    <item>
      <title>${esc(`${a.name} — ${VERDICT_META[a.verdict].label}`)}</title>
      <link>${link}</link>
      <guid>${link}</guid>
      <pubDate>${new Date(a.date).toUTCString()}</pubDate>
      <description>${esc(desc)}</description>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>The Death of SaaS — the casualty list</title>
    <link>${base}</link>
    <description>SaaS tools rendered obsolete, wounded, or surviving as AI companies ship native features.</description>
    <language>en</language>
${items}
  </channel>
</rss>`;

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};

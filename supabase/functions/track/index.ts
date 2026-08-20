// Ingest endpoint for the /live dashboard.
//
// Deployed to Supabase Edge Functions as `track` with verify_jwt = false.
// This copy is the source of record — redeploy with:
//   supabase functions deploy track --no-verify-jwt
//
// Privacy contract, in one place so it is easy to audit:
//   * The caller's IP is read from the edge headers, resolved to a COUNTRY CODE
//     in memory, and then dropped. It is never written to the database, logged,
//     or returned to the caller.
//   * The only identifier stored is a random uuid the browser keeps in
//     sessionStorage — it dies with the tab and is never linked across visits.
//   * Everything else (device / browser / os / language / screen / referrer host)
//     is coarse, non-unique, and self-reported by the browser.
//   * Requests carrying DNT are dropped client-side before they ever get here.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT =
  /bot|crawler|spider|crawling|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|axios|node-fetch|semrush|ahrefs|dataprovider|gptbot|claudebot|ccbot|bytespider|petalbot/i;

/** Longest page path we will keep. Anything longer is almost certainly junk. */
const MAX_PATH = 160;

function clean(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().slice(0, max);
  return s.length ? s : null;
}

function clientIp(req: Request): string | null {
  const cf = req.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const xff = req.headers.get('x-forwarded-for');
  if (!xff) return null;
  return xff.split(',')[0].trim() || null;
}

/** IP -> { cc, continent }. Never returns or stores the IP itself. */
async function geolocate(ip: string): Promise<{ cc: string | null; continent: string | null }> {
  const providers = [
    {
      url: `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`,
      pick: (j: any) => ({ cc: j?.country_code ?? null, continent: j?.continent_code ?? null }),
    },
    {
      url: `https://ipwho.is/${encodeURIComponent(ip)}?fields=country_code,continent_code`,
      pick: (j: any) => ({ cc: j?.country_code ?? null, continent: j?.continent_code ?? null }),
    },
  ];

  for (const p of providers) {
    try {
      const res = await fetch(p.url, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) continue;
      const got = p.pick(await res.json());
      if (got.cc && /^[A-Za-z]{2}$/.test(got.cc)) {
        return { cc: got.cc.toUpperCase(), continent: got.continent ?? null };
      }
    } catch {
      // try the next provider
    }
  }
  return { cc: null, continent: null };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: CORS });

  const ok = () => new Response(JSON.stringify({ ok: true }), {
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

  const ua = req.headers.get('user-agent') ?? '';
  if (!ua || BOT.test(ua)) return ok(); // silently ignore crawlers

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response('bad json', { status: 400, headers: CORS });
  }

  const sid = clean(body.sid, 36);
  if (!sid || !UUID.test(sid)) return new Response('bad sid', { status: 400, headers: CORS });

  const isPing = body.type === 'ping';
  const path = (clean(body.path, MAX_PATH) ?? '/').replace(/\s/g, '');

  // Existing session? Then we already know the country and can skip the lookup.
  const { data: existing } = await sb
    .from('live_sessions')
    .select('id, country_code, continent, hits')
    .eq('id', sid)
    .maybeSingle();

  if (existing && existing.hits >= 400) return ok(); // per-session flood cap

  let cc = existing?.country_code ?? null;
  let continent = existing?.continent ?? null;

  if (!existing) {
    const ip = clientIp(req);
    if (ip) {
      const geo = await geolocate(ip);
      cc = geo.cc;
      continent = geo.continent;
    }
  }

  if (existing) {
    await sb
      .from('live_sessions')
      .update({
        last_seen_at: new Date().toISOString(),
        hits: existing.hits + (isPing ? 0 : 1),
      })
      .eq('id', sid);
  } else {
    await sb.from('live_sessions').insert({
      id: sid,
      country_code: cc,
      continent,
      device: clean(body.device, 12),
      browser: clean(body.browser, 24),
      os: clean(body.os, 24),
      language: clean(body.lang, 12),
      screen: clean(body.screen, 16),
      timezone: clean(body.tz, 48),
      referrer_host: clean(body.ref, 80),
      entry_path: path,
      hits: isPing ? 0 : 1,
    });
  }

  if (!isPing) {
    await sb.from('live_events').insert({ session_id: sid, path, country_code: cc });
  }

  // Opportunistic retention sweep (~1 request in 500) so the table never grows
  // unbounded without needing a scheduled job.
  if (Math.random() < 0.002) {
    try {
      await sb.rpc('live_prune');
    } catch {
      // best effort
    }
  }

  return ok();
});

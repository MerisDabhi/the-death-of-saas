// Sponsor slot checkout — turns a filled-in sponsor form into a Dodo Payments
// checkout session, so a buyer books a rail slot without emailing anybody.
//
// Deployed to Supabase Edge Functions as `sponsor-checkout` with verify_jwt = false.
// This copy is the source of record — redeploy with:
//   supabase functions deploy sponsor-checkout --no-verify-jwt
//
// Required secrets (supabase secrets set ...):
//   DODO_API_KEY          — Dodo Payments API key. Required.
//   DODO_API_BASE         — optional; defaults to https://live.dodopayments.com.
//                           Point it at the test host to run the flow without money.
//   SITE_URL              — optional; defaults to https://thedeathofsaas.com.
//   DODO_WEBHOOK_SECRET   — not used here, but the sibling `sponsor-webhook`
//                           function needs it to actually activate a booking.
//
// Contract, in one place so it is easy to audit:
//   * Nothing here activates a slot. We only ever write a `pending` row; the
//     webhook is the single place a booking is allowed to go `active`, because
//     that is the only place we know money actually moved.
//   * Prices come from the `sponsor_slots` row, never from the request. The
//     browser picks a slot and a number of months; it does not get to price
//     them. A run of N months is the slot's one-month product bought with
//     quantity = N, so the rate card lives in the database and nowhere else.
//   * The one-active-booking-per-slot unique index is the real guard against
//     double-selling a slot. The 409 check below is a courtesy so the buyer
//     finds out before paying instead of after.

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

const DODO_API_KEY = Deno.env.get('DODO_API_KEY') ?? '';
const DODO_BASE = Deno.env.get('DODO_API_BASE') ?? 'https://live.dodopayments.com';
const SITE = Deno.env.get('SITE_URL') ?? 'https://thedeathofsaas.com';

/** Deliberately loose — the address only has to be plausible, the receipt proves it. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MAX_NAME = 40;
const MAX_TAGLINE = 80;
const MAX_MONTHS = 12;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...CORS, 'content-type': 'application/json' },
    status,
  });
}

/**
 * C0 controls, DEL, C1 controls, and the zero-width / bidi-override block.
 * Matched by codepoint rather than a regex literal so the source file itself
 * stays free of invisible characters.
 */
function isJunk(cp: number): boolean {
  return cp < 0x20 ||
    (cp >= 0x7f && cp <= 0x9f) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x2028 && cp <= 0x202e) ||
    cp === 0xfeff;
}

/**
 * Trim and strip control characters. Sponsor cards render on every page of the
 * site, so a stray newline is a layout bug and a bidi override is a spoofing
 * vector — a sponsor could display one domain and link another.
 */
function clean(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = [...v].filter((c) => !isJunk(c.codePointAt(0)!)).join('').trim();
  if (!s.length || s.length > max) return null;
  return s;
}

/** Accept a number or a numeric string; reject everything else. */
function asInt(v: unknown): number {
  if (typeof v === 'number') return Number.isInteger(v) ? v : NaN;
  // Number(true) and Number(null) are both valid integers, which is exactly the
  // coercion we do not want — only a digit string may pass.
  if (typeof v === 'string' && /^\d+$/.test(v.trim())) return Number(v.trim());
  return NaN;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  if (!DODO_API_KEY) {
    console.error(
      'DODO_API_KEY is not set — cannot open a checkout. ' +
        'Set it with: supabase secrets set DODO_API_KEY=...',
    );
    return json({ error: 'Checkout is not configured yet.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }

  // --- validation -----------------------------------------------------------

  const slotId = asInt(body.slot_id);
  if (!Number.isInteger(slotId)) return json({ error: 'slot_id must be an integer.' }, 400);

  const months = asInt(body.months);
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
    return json({ error: `months must be a whole number from 1 to ${MAX_MONTHS}.` }, 400);
  }

  const name = clean(body.name, MAX_NAME);
  if (!name) return json({ error: `name must be 1-${MAX_NAME} characters.` }, 400);

  const tagline = clean(body.tagline, MAX_TAGLINE);
  if (!tagline) return json({ error: `tagline must be 1-${MAX_TAGLINE} characters.` }, 400);

  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return json({ error: 'url must be a valid URL.' }, 400);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return json({ error: 'url must be http or https.' }, 400);
  }
  // The logo lookup is domain-keyed, so we want the bare apex-ish host.
  const logoDomain = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!logoDomain.includes('.')) return json({ error: 'url must have a real domain.' }, 400);

  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!EMAIL.test(email) || email.length > 254) {
    return json({ error: 'email must be a valid email address.' }, 400);
  }

  // --- slot availability ----------------------------------------------------

  // Sweep finished runs first, otherwise a slot whose booking ended an hour ago
  // still reads as taken and the sale is lost.
  try {
    await sb.rpc('expire_sponsor_bookings');
  } catch (err) {
    console.error('expire_sponsor_bookings failed', err);
  }

  const { data: slot, error: slotErr } = await sb
    .from('sponsor_slots')
    .select('id, active, monthly_cents, dodo_monthly_id')
    .eq('id', slotId)
    .maybeSingle();

  if (slotErr) {
    console.error('slot lookup failed', slotErr);
    return json({ error: 'Could not look up that slot.' }, 500);
  }
  if (!slot || !slot.active) return json({ error: 'That slot does not exist.' }, 400);

  const { data: taken, error: takenErr } = await sb
    .from('sponsor_bookings')
    .select('id')
    .eq('slot_id', slotId)
    .eq('status', 'active')
    .or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`)
    .limit(1);

  if (takenErr) {
    console.error('availability check failed', takenErr);
    return json({ error: 'Could not check slot availability.' }, 500);
  }
  if (taken && taken.length) return json({ error: 'That slot is already booked.' }, 409);

  const productId = slot.dodo_monthly_id;
  if (!productId) return json({ error: 'This slot is not open for checkout yet.' }, 503);

  // The price the buyer sees is the price the database holds, times the months
  // they picked. Nothing from the request reaches this number.
  const amountCents = slot.monthly_cents * months;

  // --- pending booking ------------------------------------------------------

  // Written before the Dodo call so the webhook has something to point at even
  // if this request dies between creating the session and returning it.
  const { data: booking, error: insertErr } = await sb
    .from('sponsor_bookings')
    .insert({
      slot_id: slotId,
      name,
      tagline,
      url: parsed.toString(),
      logo_domain: logoDomain,
      months,
      status: 'pending',
      amount_cents: amountCents,
      email,
    })
    .select('id')
    .single();

  if (insertErr || !booking) {
    console.error('booking insert failed', insertErr);
    return json({ error: 'Could not create the booking.' }, 500);
  }

  // --- Dodo checkout session -----------------------------------------------

  const label = months === 1 ? '1 month' : `${months} months`;

  let dodoRes: Response;
  try {
    dodoRes = await fetch(`${DODO_BASE}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${DODO_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        // One unit of the slot's product is one month, so a longer run is the
        // same product at a higher quantity. Dodo multiplies the line total.
        product_cart: [{ product_id: productId, quantity: months }],
        customer: { email, name },
        return_url: `${SITE}/sponsor/success?b=${booking.id}`,
        // metadata is the only thing that survives the round trip to the
        // webhook, so the booking id has to ride along here.
        metadata: {
          booking_id: booking.id,
          slot_id: String(slotId),
          months: String(months),
          run: label,
        },
      }),
    });
  } catch (err) {
    console.error('dodo checkout request failed', err);
    await sb.from('sponsor_bookings').delete().eq('id', booking.id);
    return json({ error: 'Could not start checkout.' }, 502);
  }

  if (!dodoRes.ok) {
    // Roll the pending row back — a booking nobody can pay for is just noise
    // that the buyer would then see as "already booked" on their next attempt.
    const detail = await dodoRes.text().catch(() => '');
    console.error(`dodo checkout ${dodoRes.status}`, detail);
    await sb.from('sponsor_bookings').delete().eq('id', booking.id);
    return json({ error: 'Could not start checkout.' }, 502);
  }

  const payload = await dodoRes.json().catch(() => ({} as Record<string, unknown>));

  // Dodo has shipped more than one shape for this response; accept all of them
  // rather than breaking the flow the next time they rename a field.
  const sessionId = payload.session_id ?? payload.checkout_id ?? null;
  const checkoutUrl = payload.checkout_url ?? payload.url ?? payload.payment_link ?? null;

  if (!checkoutUrl) {
    console.error('dodo returned no checkout url', JSON.stringify(payload));
    await sb.from('sponsor_bookings').delete().eq('id', booking.id);
    return json({ error: 'Could not start checkout.' }, 502);
  }

  if (sessionId) {
    // Best effort — losing this only costs us reconciliation convenience, the
    // webhook keys off metadata.booking_id, not the session id.
    const { error: sessionErr } = await sb
      .from('sponsor_bookings')
      .update({ dodo_session_id: String(sessionId) })
      .eq('id', booking.id);
    if (sessionErr) console.error('could not store session id', sessionErr);
  }

  return json({
    checkout_url: String(checkoutUrl),
    booking_id: booking.id,
    amount_cents: amountCents,
    months,
  });
});

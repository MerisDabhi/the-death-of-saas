// Sponsor slot webhook — the one place a booking is allowed to become `active`.
//
// Deployed to Supabase Edge Functions as `sponsor-webhook` with verify_jwt = false.
// This copy is the source of record — redeploy with:
//   supabase functions deploy sponsor-webhook --no-verify-jwt
//
// Required secrets (supabase secrets set ...):
//   DODO_WEBHOOK_SECRET   — Standard Webhooks signing secret from the Dodo
//                           dashboard, usually prefixed `whsec_`. Required.
//                           Without it we reject everything: an unauthenticated
//                           caller who could forge this endpoint would get free
//                           sponsor placement.
//   DODO_API_KEY          — not used here; the sibling `sponsor-checkout`
//                           function needs it.
//
// Contract, in one place so it is easy to audit:
//   * verify_jwt is off, so the HMAC signature IS the authentication. Nothing
//     touches the database before the signature checks out.
//   * Webhooks retry. Every path below is idempotent and answers 200 for
//     anything we have decided not to act on, so Dodo stops resending. We only
//     return a non-2xx when retrying could actually help (bad signature is 401
//     so a misconfigured secret shows up loudly in their dashboard).
//   * A refunded payment takes the card back down. Placement is paid for; if
//     the money goes back, so does the slot.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, webhook-id, webhook-timestamp, webhook-signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** Event types that mean "the money arrived". Everything else is noise to us. */
const PAID = new Set(['payment.succeeded', 'checkout.session.completed']);

/** Event types that mean "the money went back". The card comes down. */
const REVERSED = new Set(['refund.succeeded', 'dispute.won', 'dispute.accepted']);

/** Standard Webhooks replay window. Five minutes is the scheme's own default. */
const MAX_SKEW_MS = 5 * 60 * 1000;

/** A booked "month" is 30 days, which is what the product description promises. */
const DAYS_PER_MONTH = 30;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...CORS, 'content-type': 'application/json' },
    status,
  });
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < view.length; i++) bin += String.fromCharCode(view[i]);
  return btoa(bin);
}

/**
 * Length-independent-ish equality. We compare the full strings without an early
 * return so a network attacker cannot walk the signature one byte at a time.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Standard Webhooks verification, which is what Dodo implements.
 *
 * Signed content is `${id}.${timestamp}.${rawBody}` — the raw body, byte for
 * byte, which is why the handler must never re-serialise the JSON before this
 * runs. The header may carry several space-separated `v1,<sig>` pairs during a
 * secret rotation; any one matching is enough.
 */
async function verify(req: Request, raw: string, secret: string): Promise<boolean> {
  const id = req.headers.get('webhook-id');
  const ts = req.headers.get('webhook-timestamp');
  const header = req.headers.get('webhook-signature');
  if (!id || !ts || !header) return false;

  // Replay guard. A valid signature stays valid forever, so freshness is the
  // only thing stopping a captured request from being replayed.
  const tsSeconds = Number(ts);
  if (!Number.isFinite(tsSeconds)) return false;
  if (Math.abs(Date.now() - tsSeconds * 1000) > MAX_SKEW_MS) return false;

  // `whsec_` is a human-facing prefix, not part of the key material.
  const rawSecret = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;

  let keyBytes: Uint8Array;
  try {
    keyBytes = b64ToBytes(rawSecret);
  } catch {
    console.error('DODO_WEBHOOK_SECRET is not valid base64');
    return false;
  }

  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signed = `${id}.${ts}.${raw}`;
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signed));
  const expected = bytesToB64(mac);

  for (const part of header.split(' ')) {
    const comma = part.indexOf(',');
    if (comma < 0) continue;
    const version = part.slice(0, comma);
    const sig = part.slice(comma + 1);
    if (version !== 'v1') continue;
    if (timingSafeEqual(sig, expected)) return true;
  }
  return false;
}

/** Takes a paid-for card back down after a refund or a lost dispute. */
async function reverse(paymentId: string | null): Promise<Response> {
  if (!paymentId) return json({ ignored: true, reason: 'no payment id' });

  const { error } = await sb
    .from('sponsor_bookings')
    .update({ status: 'cancelled', ends_at: new Date().toISOString() })
    .eq('dodo_payment_id', paymentId)
    .in('status', ['active', 'pending']);

  if (error) {
    console.error('could not reverse booking', paymentId, error);
    return json({ error: 'reversal failed' }, 500);
  }
  return json({ ok: true, reversed: true });
}

Deno.serve(async (req: Request) => {
  // No preflight branch: this endpoint is server-to-server only, a browser
  // never calls it.
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  // Raw first — parsing and re-stringifying would change the bytes and break
  // the HMAC.
  const raw = await req.text();

  const secret = Deno.env.get('DODO_WEBHOOK_SECRET');
  if (!secret) {
    console.error(
      'DODO_WEBHOOK_SECRET is not set — refusing to trust an unsigned webhook. ' +
        'Set it with: supabase secrets set DODO_WEBHOOK_SECRET=whsec_...',
    );
    return json({ error: 'Webhook not configured.' }, 500);
  }

  if (!(await verify(req, raw, secret))) {
    console.error('webhook signature verification failed');
    return json({ error: 'Invalid signature.' }, 401);
  }

  let payload: Record<string, any>;
  try {
    payload = JSON.parse(raw);
  } catch {
    // Signed but unparseable — retrying will not help.
    return json({ ignored: true, reason: 'bad json' });
  }

  const type = payload?.type;
  const data = payload?.data ?? {};
  const paymentId = data?.payment_id ? String(data.payment_id) : data?.id ? String(data.id) : null;

  if (typeof type !== 'string') return json({ ignored: true });
  if (REVERSED.has(type)) return await reverse(paymentId);
  if (!PAID.has(type)) {
    // 200 so Dodo stops retrying an event we deliberately do not handle.
    return json({ ignored: true });
  }

  const bookingId = data?.metadata?.booking_id ?? null;
  if (!bookingId || typeof bookingId !== 'string') {
    return json({ ignored: true, reason: 'no booking_id' });
  }

  const { data: booking, error: lookupErr } = await sb
    .from('sponsor_bookings')
    .select('id, months, status, amount_cents')
    .eq('id', bookingId)
    .maybeSingle();

  if (lookupErr) {
    // A genuine transient failure — this is the one case worth a retry.
    console.error('booking lookup failed', lookupErr);
    return json({ error: 'lookup failed' }, 500);
  }
  if (!booking) return json({ ignored: true, reason: 'unknown booking' });

  // Idempotency: retries of an event we already processed must be cheap and
  // must not extend the run by another N months.
  if (booking.status === 'active') return json({ ok: true, already: true });
  if (booking.status === 'cancelled') return json({ ignored: true, reason: 'cancelled' });

  // Belt and braces on the amount. The checkout is built server-side from the
  // slot's own price, so this should never fire — but it is the difference
  // between "cannot be underpaid" and "is not known to be underpayable".
  // Tax rides on top of the product price, so the paid total is a floor, not
  // an equality.
  const paid = Number(data?.total_amount);
  if (Number.isFinite(paid) && booking.amount_cents && paid < booking.amount_cents) {
    console.error(
      `underpaid booking ${booking.id}: paid ${paid}, expected >= ${booking.amount_cents}`,
    );
    await sb.from('sponsor_bookings').update({ status: 'cancelled' }).eq('id', booking.id);
    return json({ ok: false, reason: 'underpaid' });
  }

  // Clear out any run that has already finished, otherwise the one-active-row-
  // per-slot unique index rejects this activation over a booking that is dead
  // in every sense except its status column.
  try {
    await sb.rpc('expire_sponsor_bookings');
  } catch (err) {
    console.error('expire_sponsor_bookings failed', err);
  }

  const now = new Date();
  const months = booking.months ?? 1;
  const ends = new Date(now.getTime() + months * DAYS_PER_MONTH * 24 * 60 * 60 * 1000);

  const patch: Record<string, unknown> = {
    status: 'active',
    starts_at: now.toISOString(),
    ends_at: ends.toISOString(),
  };
  if (paymentId) patch.dodo_payment_id = paymentId;

  const { error: updateErr } = await sb
    .from('sponsor_bookings')
    .update(patch)
    .eq('id', booking.id);

  if (updateErr) {
    // 23505 = unique violation: somebody else holds the slot, or this payment
    // id already landed on another row. Either way the sale cannot stand, so
    // cancel it and answer 200 — a 500 would have Dodo retrying this forever.
    if (updateErr.code === '23505') {
      console.error('slot already taken, cancelling booking', booking.id, updateErr.details ?? '');
      await sb.from('sponsor_bookings').update({ status: 'cancelled' }).eq('id', booking.id);
      return json({ ok: false, reason: 'slot taken' });
    }
    console.error('activation failed', updateErr);
    return json({ error: 'activation failed' }, 500);
  }

  return json({ ok: true });
});

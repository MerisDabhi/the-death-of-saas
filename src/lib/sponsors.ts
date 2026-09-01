import { supabase } from './supabase';

/** One rail position. `name` is null when the slot is unsold. */
export interface RailSlot {
  slot_id: number;
  rail: 'left' | 'right';
  rank: number;
  name: string | null;
  tagline: string | null;
  url: string | null;
  logo_domain: string | null;
  ends_at: string | null;
}

/**
 * One row of `sponsor_availability`. These field names are the RPC's, verified
 * against the function signature — **there is no weekly price anywhere in the
 * schema**. The UI used to declare a `weekly_cents` here and print it; because
 * RPC results are cast rather than parsed, TypeScript could not catch that the
 * column does not exist, and every price on the site rendered as `$NaN`.
 * Sponsorship is priced per month, which is what `sponsor_slots` actually holds.
 */
export interface SlotPrice {
  slot_id: number;
  rail: 'left' | 'right';
  rank: number;
  monthly_cents: number;
  taken: boolean;
  free_at: string | null;
}

// The rail renders twice on every one of ~900 pages, so both lookups are
// fetched once per build and reused.
let railCache: RailSlot[] | null = null;
let priceCache: Record<number, SlotPrice> | null = null;

/**
 * Rail contents at build time. The site is a static build, so this is a
 * snapshot — SponsorRail re-fetches the same RPC in the browser so a slot sold
 * after the last deploy still goes live without a rebuild.
 */
export async function getRailSlots(): Promise<RailSlot[]> {
  if (railCache) return railCache;
  try {
    const { data, error } = await supabase.rpc('sponsor_rail');
    if (error) throw new Error(error.message);
    railCache = (data ?? []) as RailSlot[];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[sponsors] rail unavailable (${msg}) — rendering empty slots.`);
    railCache = [];
  }
  return railCache;
}

/** Slot pricing, used for the "from $X / month" hint on unsold slots. */
export async function getSlotPrices(): Promise<Record<number, SlotPrice>> {
  if (priceCache) return priceCache;
  const map: Record<number, SlotPrice> = {};
  try {
    const { data, error } = await supabase.rpc('sponsor_availability');
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as SlotPrice[]) map[r.slot_id] = r;
  } catch {
    /* prices are a nicety — fall back to the generic copy */
  }
  priceCache = map;
  return priceCache;
}

/**
 * Cents to a dollar string, or `null` when there is no usable number.
 *
 * Every price on this site goes through here. It returns null rather than a
 * string precisely so a missing or malformed price cannot reach the page: the
 * caller has to decide what to show instead, and `$NaN` stops being reachable.
 */
export function usd(cents: number | null | undefined): string | null {
  if (typeof cents !== 'number' || !Number.isFinite(cents) || cents < 0) return null;
  return `$${Math.round(cents / 100).toLocaleString('en-US')}`;
}

/** The cheapest active slot, for "from $X / month" copy. Null if unknown. */
export function fromPrice(prices: Record<number, SlotPrice>): string | null {
  const cents = Object.values(prices)
    .map((p) => p.monthly_cents)
    .filter((c): c is number => typeof c === 'number' && Number.isFinite(c) && c > 0);
  return cents.length ? usd(Math.min(...cents)) : null;
}

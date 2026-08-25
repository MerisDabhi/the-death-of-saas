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

export interface SlotPrice {
  slot_id: number;
  weekly_cents: number;
  monthly_cents: number;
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

/** Slot pricing, used for the "from $X / week" hint on unsold slots. */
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

export function centsToUsd(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

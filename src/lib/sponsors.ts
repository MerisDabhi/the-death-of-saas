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

export function centsToUsd(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

/**
 * The tints a sponsor card can wear.
 *
 * Two bands are deliberately missing. **Red (roughly 340–40°) is a verdict on
 * this site** — `--c-killed` is what a dead tool is painted with — so a
 * red-washed sponsor card would read as an accusation. **Green (120–170°) is
 * the brand accent and `SURVIVED`**, so it would read as an endorsement.
 * Sponsorship buys placement and says nothing either way, and the colour has to
 * hold that line.
 *
 * What is left is spaced far enough apart that neighbours are told apart at a
 * glance rather than merely being different numbers.
 */
const TINTS = [42, 188, 215, 258, 292, 320];

/** Stable index into TINTS for a sponsor. */
function tintIndex(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return h % TINTS.length;
}

/**
 * A stable tint per sponsor, so a column of cards reads as a set of distinct
 * products instead of one box repeated. Fed to the `.sponsor-card` CSS as
 * `--sponsor-hue`: a pastel wash on paper, a deep stain on the near-black
 * canvas.
 *
 * Derived from the domain rather than sampled from the favicon, because the
 * icon sources send no CORS headers — a canvas read of them taints and throws.
 * A hash gives the same spread, is deterministic (a sponsor's tint never
 * changes between renders, themes or visits), and costs nothing.
 *
 * Lives here, not in a component, so the rail and the booking preview cannot
 * drift: a buyer proofreads the preview and gets the rail.
 */
export function hueFor(domain: string | null | undefined, fallback = ''): number {
  return TINTS[tintIndex((domain || fallback || '').toLowerCase())];
}

/**
 * Tints for one rail, in render order, guaranteed not to repeat between
 * neighbours.
 *
 * Hashing alone collides: with six tints, any two adjacent sponsors land on the
 * same one about one time in six, and two identically-washed cards stacked on
 * each other is exactly the sameness the tint exists to break. Walking the list
 * and nudging a repeat to the next free tint costs nothing and is still stable,
 * because the rail order is.
 */
export function railHues(keys: (string | null | undefined)[]): number[] {
  const out: number[] = [];
  for (const key of keys) {
    let i = tintIndex((key || '').toLowerCase());
    // At most TINTS.length steps, so this terminates even in a rail longer than
    // the palette — where a repeat is unavoidable and simply lands furthest away.
    for (let step = 0; step < TINTS.length; step++) {
      const candidate = TINTS[(i + step) % TINTS.length];
      if (candidate !== out[out.length - 1]) {
        i = (i + step) % TINTS.length;
        break;
      }
    }
    out.push(TINTS[i]);
  }
  return out;
}

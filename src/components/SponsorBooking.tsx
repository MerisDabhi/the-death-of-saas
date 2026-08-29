import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * The whole sponsor flow, start to finish: pick a slot, pick how many months,
 * type the card, pay. No account, no email, no waiting on a human — the Dodo
 * webhook is what puts the card in the rail, so a slot goes live seconds after
 * the payment clears.
 */

const FALLBACK_EMAIL = 'merisdabhi00@gmail.com';

/** Run lengths on offer. A "month" is 30 days, same as the Dodo product says. */
const MONTH_CHOICES = [1, 3, 6, 12] as const;
type Months = (typeof MONTH_CHOICES)[number];

const MAX_NAME = 40;
const MAX_TAGLINE = 80;

/** Slots per rail. Only used to draw the position glyph. */
const RANKS = [1, 2, 3];

interface Slot {
  slot_id: number;
  rail: 'left' | 'right';
  rank: number;
  monthly_cents: number;
  taken: boolean;
  free_at: string | null;
}

const usd = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

const RANK_WORD: Record<number, string> = { 1: 'First', 2: 'Second', 3: 'Third' };

const railName = (s: Slot) => `${s.rail === 'left' ? 'Left' : 'Right'} rail`;
const rankName = (s: Slot) => `${RANK_WORD[s.rank] ?? `#${s.rank}`} position`;
const positionLabel = (s: Slot) => `${railName(s)} — ${(RANK_WORD[s.rank] ?? `#${s.rank}`).toLowerCase()}`;

function freeDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function endDate(months: number) {
  const d = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Three stacked ticks with this slot's rank filled in — says "which position"
 * faster than the words next to it do.
 */
function PositionGlyph({ rank, dim }: { rank: number; dim: boolean }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 flex-col gap-[3px]">
      {RANKS.map((r) => (
        <span
          key={r}
          className={[
            'block h-[7px] w-[13px] rounded-[2px] border transition-colors',
            r === rank
              ? dim
                ? 'border-hair-strong bg-hair-strong'
                : 'border-primary/60 bg-primary/40'
              : 'border-hair',
          ].join(' ')}
        />
      ))}
    </span>
  );
}

/** Favicon chain, same three sources the rest of the site uses. */
function faviconChain(url: string): string[] {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (!h.includes('.')) return [];
    return [
      `https://icons.duckduckgo.com/ip3/${h}.ico`,
      `https://www.google.com/s2/favicons?sz=128&domain=${h}`,
      `https://icon.horse/icon/${h}`,
    ];
  } catch {
    return [];
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** A URL people can actually type: bare domains get an https:// in front. */
function normaliseUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname.replace(/^www\./, '').includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function hostOf(url: string | null): string {
  if (!url) return 'yoursite.com';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'yoursite.com';
  }
}

const field =
  'rounded-lg border border-hair bg-surface-container-low px-3 py-2.5 text-[13.5px] text-on-surface outline-none transition-colors placeholder:text-faint focus:border-primary/50 focus:bg-card';

export default function SponsorBooking() {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [months, setMonths] = useState<Months>(1);

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setFailed(false);
    const { data, error: rpcErr } = await supabase.rpc('sponsor_availability');
    if (rpcErr || !data) {
      setFailed(true);
      return;
    }
    setSlots(data as Slot[]);
  }

  useEffect(() => {
    load();
  }, []);

  const open = useMemo(() => slots?.find((s) => s.slot_id === openId) ?? null, [slots, openId]);
  const cleanUrl = normaliseUrl(url);
  const chain = faviconChain(cleanUrl ?? '');
  const total = open ? open.monthly_cents * months : 0;

  const ready = Boolean(
    open && !open.taken && name.trim() && tagline.trim() && cleanUrl && EMAIL.test(email.trim()),
  );

  async function book() {
    if (!open || !ready || busy) return;
    setBusy(true);
    setError(null);

    const base = (import.meta.env.PUBLIC_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
    if (!base) {
      setError('Checkout is unavailable right now. Please try again shortly.');
      setBusy(false);
      return;
    }

    try {
      const res = await fetch(`${base}/functions/v1/sponsor-checkout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slot_id: open.slot_id,
          months,
          name: name.trim(),
          tagline: tagline.trim(),
          url: cleanUrl,
          email: email.trim(),
        }),
      });
      const payload = await res.json().catch(() => ({}) as Record<string, unknown>);

      if (!res.ok || !payload.checkout_url) {
        // 409 is the one worth re-reading availability for: somebody bought the
        // slot while this form was open. Close the panel too — the grid now
        // shows it as booked, and the error sits above the grid where it is
        // still readable.
        if (res.status === 409) {
          await load();
          setOpenId(null);
        }
        setError(
          typeof payload.error === 'string'
            ? payload.error
            : 'Could not start checkout. Please try again.',
        );
        setBusy(false);
        return;
      }

      // Leave `busy` on: the tab is navigating away, and re-enabling the button
      // would only invite a second checkout on the way out.
      window.location.href = String(payload.checkout_url);
    } catch {
      setError('Could not reach checkout. Check your connection and try again.');
      setBusy(false);
    }
  }

  if (failed) {
    return (
      <div className="rounded-2xl border border-hair bg-card p-8 text-center">
        <p className="text-[14px] text-on-surface-variant">Could not load slot availability.</p>
        <button onClick={load} className="btn-ghost mt-3 !text-[13px]">
          Try again
        </button>
        <p className="mt-3 font-mono text-[11px] text-faint">
          Or email{' '}
          <a
            href={`mailto:${FALLBACK_EMAIL}`}
            className="text-primary no-underline hover:underline"
          >
            {FALLBACK_EMAIL}
          </a>
        </p>
      </div>
    );
  }

  if (!slots) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-[7.25rem] animate-pulse rounded-2xl border border-hair bg-surface-container/40"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[26px] leading-none text-on-surface">Pick a slot</h2>
        <span className="font-mono text-[11.5px] text-faint">
          {slots.filter((s) => !s.taken).length} of {slots.length} open
        </span>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-killed/40 bg-killed/[0.06] px-3.5 py-2.5 text-[13px] text-on-surface"
        >
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {slots.map((s, i) => {
          const isOpen = s.slot_id === openId;
          return (
            <button
              key={s.slot_id}
              onClick={() => {
                if (s.taken) return;
                setOpenId(isOpen ? null : s.slot_id);
                setError(null);
              }}
              disabled={s.taken}
              aria-expanded={isOpen}
              className={[
                'group relative flex flex-col gap-3 overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200',
                s.taken
                  ? 'cursor-not-allowed border-hair bg-surface-container-low'
                  : isOpen
                    ? 'border-primary/55 bg-primary/[0.05] shadow-lift'
                    : 'border-hair bg-card hover:-translate-y-px hover:border-hair-strong hover:shadow-lift',
              ].join(' ')}
            >
              {!s.taken && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-hair-strong to-transparent"
                />
              )}

              <div className="flex items-start gap-3">
                <PositionGlyph rank={s.rank} dim={s.taken} />
                <span className="min-w-0 flex-1">
                  <span
                    className={[
                      'block truncate text-[13.5px] font-semibold',
                      s.taken ? 'text-on-surface-variant' : 'text-on-surface',
                    ].join(' ')}
                  >
                    {railName(s)}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint">
                    {rankName(s)}
                  </span>
                </span>
                {i === 0 && !s.taken && (
                  <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-primary">
                    most seen
                  </span>
                )}
                {s.taken && (
                  <span className="shrink-0 rounded-full border border-hair px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-faint">
                    booked
                  </span>
                )}
              </div>

              <div className="mt-auto flex items-baseline justify-between gap-2 border-t border-hair pt-3">
                <span className="flex items-baseline gap-1.5">
                  <span
                    className={[
                      'tnum font-display text-[27px] leading-none',
                      s.taken ? 'text-faint' : 'text-primary',
                    ].join(' ')}
                  >
                    {usd(s.monthly_cents)}
                  </span>
                  <span className="font-mono text-[10.5px] text-faint">/ mo</span>
                </span>
                <span className="font-mono text-[10.5px] text-faint">
                  {s.taken ? (
                    <>free {freeDate(s.free_at) ?? 'soon'}</>
                  ) : isOpen ? (
                    'selected'
                  ) : (
                    <span className="transition-colors group-hover:text-primary">book &rarr;</span>
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {open && (
        <div className="relative overflow-hidden rounded-2xl border border-primary/40 bg-primary/[0.035] p-5 sm:p-7">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent"
          />

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[22px] leading-none text-on-surface">
              {positionLabel(open)}
            </h3>
            <button
              onClick={() => setOpenId(null)}
              className="font-mono text-[11px] text-faint transition-colors hover:text-on-surface"
            >
              close
            </button>
          </div>

          <div className="mt-6 grid gap-7 lg:grid-cols-[minmax(0,1fr)_11rem]">
            <div className="min-w-0">
              <div className="label">how many months</div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MONTH_CHOICES.map((m) => {
                  const active = months === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setMonths(m)}
                      aria-pressed={active}
                      className={[
                        'rounded-lg border px-3 py-2.5 text-left transition-all duration-150',
                        active
                          ? 'border-primary bg-primary/10 shadow-lift'
                          : 'border-hair bg-card hover:border-hair-strong',
                      ].join(' ')}
                    >
                      <span className="block font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">
                        {m === 1 ? '1 month' : `${m} months`}
                      </span>
                      <span className="tnum mt-0.5 block text-[15px] font-semibold text-on-surface">
                        {usd(open.monthly_cents * m)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="label mt-7">your card</div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, MAX_NAME))}
                  placeholder="Tool name"
                  aria-label="Tool name"
                  className={field}
                />
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="yoursite.com"
                  aria-label="Link"
                  inputMode="url"
                  className={field}
                />
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value.slice(0, MAX_TAGLINE))}
                  placeholder="One line about what it does"
                  aria-label="One-line pitch"
                  className={`${field} sm:col-span-2`}
                />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com — for the receipt"
                  aria-label="Email for the receipt"
                  inputMode="email"
                  className={`${field} sm:col-span-2`}
                />
              </div>
              <p className="mt-2 font-mono text-[10.5px] text-faint">
                {MAX_TAGLINE - tagline.length} characters left on the pitch · everything is
                editable later
              </p>

              <div className="mt-7 flex flex-wrap items-end justify-between gap-4 border-t border-hair pt-5">
                <div>
                  <div className="label">total</div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="tnum font-display text-[34px] leading-none text-primary">
                      {usd(total)}
                    </span>
                    <span className="font-mono text-[11px] text-faint">
                      {usd(open.monthly_cents)} × {months === 1 ? '1 month' : `${months} months`}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-[10.5px] leading-relaxed text-faint">
                    Runs until {endDate(months)} · one charge, no renewal · tax added at checkout
                  </p>
                </div>

                <button
                  onClick={book}
                  disabled={!ready || busy}
                  className="btn-primary !text-[13px] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {busy ? 'hourglass_top' : 'bolt'}
                  </span>
                  {busy ? 'Opening checkout…' : `Pay ${usd(total)} and go live`}
                </button>
              </div>
              <p className="mt-3 font-mono text-[10.5px] text-faint">
                Secure checkout by Dodo Payments. No account needed — your card is in the rail
                seconds after the payment clears.
              </p>
            </div>

            {/* Mirrors SponsorRailIsland's paid card exactly, so what a buyer
                proofreads here is what the rail renders. */}
            <div className="lg:pt-1">
              <div className="label">live preview</div>
              <div className="relative mt-2.5 flex w-44 flex-col gap-2 rounded-[13px] border border-hair bg-card p-3.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-hair-strong to-transparent"
                />
                <div className="flex w-full items-center gap-2">
                  <span className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-[7px] bg-surface-container text-[10.5px] font-semibold text-on-surface-variant ring-1 ring-inset ring-hair">
                    {(name || '?').slice(0, 1).toUpperCase()}
                    {chain.length > 0 && (
                      <img
                        key={chain[0]}
                        src={chain[0]}
                        alt=""
                        className="absolute inset-0 h-full w-full bg-card object-contain p-[3px]"
                        data-fallback={chain.slice(1).join('|')}
                        onError={(e) => {
                          const img = e.currentTarget;
                          const rest = (img.dataset.fallback || '').split('|').filter(Boolean);
                          const i = Number(img.dataset.fbi || '0');
                          if (i < rest.length) {
                            img.dataset.fbi = String(i + 1);
                            img.src = rest[i];
                            return;
                          }
                          img.style.display = 'none';
                        }}
                      />
                    )}
                  </span>
                  <span className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-on-surface">
                    {name || 'Your tool'}
                  </span>
                </div>
                <p className="line-clamp-5 text-[11.5px] leading-[1.5] text-on-surface-variant">
                  {tagline || 'One short line about what it does.'}
                </p>
                <span className="mt-0.5 flex w-full items-center justify-between gap-2 border-t border-hair pt-2">
                  <span className="truncate font-mono text-[10px] tracking-tight text-faint">
                    {hostOf(cleanUrl)}
                  </span>
                  <span className="material-symbols-outlined shrink-0 text-[13px] text-faint">
                    arrow_outward
                  </span>
                </span>
              </div>
              <p className="mt-2.5 w-44 font-mono text-[10px] leading-relaxed text-faint">
                Actual size, exactly as it appears in the rail.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

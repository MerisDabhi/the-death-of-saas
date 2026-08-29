import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * The whole sponsor flow, start to finish: pick a slot, pick how many months,
 * type the card, pay. No email, no waiting on a human — the Dodo webhook is what
 * puts the card in the rail, so a slot goes live seconds after the payment
 * clears.
 */

const FALLBACK_EMAIL = 'merisdabhi00@gmail.com';

/** Run lengths on offer. A "month" is 30 days, same as the Dodo product says. */
const MONTH_CHOICES = [1, 3, 6, 12] as const;
type Months = (typeof MONTH_CHOICES)[number];

const MAX_NAME = 40;
const MAX_TAGLINE = 80;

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

const RANK_WORD: Record<number, string> = { 1: 'top', 2: 'second' };

function positionLabel(s: Slot) {
  return `${s.rail === 'left' ? 'Left' : 'Right'} rail — ${RANK_WORD[s.rank] ?? `#${s.rank}`}`;
}

function freeDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function endDate(months: number) {
  const d = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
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
  const chain = faviconChain(normaliseUrl(url) ?? '');
  const total = open ? open.monthly_cents * months : 0;

  const cleanUrl = normaliseUrl(url);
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
      <div className="rounded-xl border border-hair bg-card p-6 text-center">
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
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-hair bg-surface-container/50"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-killed/40 bg-killed/[0.06] px-3.5 py-2.5 text-[13px] text-on-surface"
        >
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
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
                'rounded-xl border p-4 text-left transition-all',
                s.taken
                  ? 'cursor-not-allowed border-hair bg-card opacity-60'
                  : isOpen
                    ? 'border-primary/60 bg-primary/[0.06] shadow-lift'
                    : 'border-hair bg-card hover:border-hair-strong hover:shadow-lift',
              ].join(' ')}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[14px] font-semibold text-on-surface">
                  {positionLabel(s)}
                </span>
                {i === 0 && !s.taken && (
                  <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-primary">
                    most visible
                  </span>
                )}
                {s.taken && (
                  <span className="shrink-0 rounded-full border border-hair px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-faint">
                    booked
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2">
                <span className="tnum font-display text-[28px] leading-none text-primary">
                  {usd(s.monthly_cents)}
                </span>
                <span className="font-mono text-[11px] text-faint">/ month</span>
              </div>

              <div className="mt-2.5 inline-flex items-center gap-1 font-mono text-[10.5px] text-faint">
                {s.taken ? (
                  <>free again {freeDate(s.free_at) ?? 'soon'}</>
                ) : (
                  <>
                    {isOpen ? 'hide' : 'book this slot'}
                    <span
                      className="material-symbols-outlined text-[13px] transition-transform"
                      style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}
                    >
                      expand_more
                    </span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {open && (
        <div className="rounded-xl border border-primary/40 bg-primary/[0.04] p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[22px] leading-none text-on-surface">
              {positionLabel(open)}
            </h3>
            <button
              onClick={() => setOpenId(null)}
              className="font-mono text-[11px] text-faint hover:text-on-surface"
            >
              close
            </button>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_11rem]">
            <div className="min-w-0">
              <div className="label">how many months</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {MONTH_CHOICES.map((m) => {
                  const active = months === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setMonths(m)}
                      aria-pressed={active}
                      className={[
                        'rounded-lg border px-3.5 py-2 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/10'
                          : 'border-hair bg-card hover:border-hair-strong',
                      ].join(' ')}
                    >
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-faint">
                        {m === 1 ? '1 month' : `${m} months`}
                      </span>
                      <span className="tnum text-[15px] font-semibold text-on-surface">
                        {usd(open.monthly_cents * m)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="label mt-6">your card</div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, MAX_NAME))}
                  placeholder="Tool name"
                  aria-label="Tool name"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50"
                />
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="yoursite.com"
                  aria-label="Link"
                  inputMode="url"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50"
                />
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value.slice(0, MAX_TAGLINE))}
                  placeholder="One line about what it does"
                  aria-label="One-line pitch"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50 sm:col-span-2"
                />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com — for the receipt"
                  aria-label="Email for the receipt"
                  inputMode="email"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50 sm:col-span-2"
                />
              </div>
              <p className="mt-1.5 font-mono text-[10.5px] text-faint">
                {MAX_TAGLINE - tagline.length} characters left on the pitch. Everything here can be
                changed later — just reply to your receipt.
              </p>

              <div className="label mt-6">what you get</div>
              <ul className="mt-2 flex flex-col gap-2">
                {[
                  'Your logo, name and one line of pitch in this exact rail position.',
                  'Shown on every content page — the list, each verdict, compare, graveyard, timeline.',
                  'A direct link to your site, opened in a new tab.',
                  'Visible on screens 1400px and wider, where the rails have room to sit.',
                  'Labelled sponsored, always — and the link carries rel="sponsored".',
                ].map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2 text-[13.5px] leading-relaxed text-on-surface-variant"
                  >
                    <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-primary">
                      check
                    </span>
                    {f}
                  </li>
                ))}
              </ul>

              <div className="mt-6 rounded-lg border border-hair bg-card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-mono text-[11.5px] text-on-surface-variant">
                    {usd(open.monthly_cents)} × {months === 1 ? '1 month' : `${months} months`}
                  </span>
                  <span className="tnum font-display text-[26px] leading-none text-primary">
                    {usd(total)}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[10.5px] leading-relaxed text-faint">
                  One payment, no renewal. Runs from the moment it clears until {endDate(months)}.
                  Any sales tax is added at checkout.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={book}
                  disabled={!ready || busy}
                  className="btn-primary !text-[13px] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {busy ? 'hourglass_top' : 'bolt'}
                  </span>
                  {busy ? 'Opening checkout…' : `Pay ${usd(total)} and go live`}
                </button>
                <span className="font-mono text-[10.5px] text-faint">
                  Secure checkout by Dodo Payments
                </span>
              </div>
              <p className="mt-3 max-w-prose font-mono text-[11px] leading-relaxed text-faint">
                Your card appears in the rail as soon as the payment clears — usually within a few
                seconds. Nobody has to approve it.
              </p>
            </div>

            <div className="lg:pt-1">
              <div className="label">live preview</div>
              {/* Mirrors SponsorRailIsland's CARD exactly, min-height included, so
                  what a buyer proofreads here is what the rail renders. */}
              <div className="mt-2 flex min-h-36 w-44 flex-col gap-2 rounded-xl border border-hair bg-card p-4">
                <div className="flex w-full items-center gap-2">
                  <span className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-hair bg-card text-[11px] font-semibold text-on-surface-variant">
                    {(name || '?').slice(0, 1).toUpperCase()}
                    {chain.length > 0 && (
                      <img
                        key={chain[0]}
                        src={chain[0]}
                        alt=""
                        className="absolute inset-0 h-full w-full bg-card object-contain p-1"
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
                  <span className="truncate text-[13px] font-semibold text-on-surface">
                    {name || 'Your tool'}
                  </span>
                </div>
                <p className="line-clamp-5 text-[11.5px] leading-relaxed text-on-surface-variant">
                  {tagline || 'One short line about what it does.'}
                </p>
                <span className="mt-auto inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-faint">
                  visit
                  <span className="material-symbols-outlined text-[11px]">open_in_new</span>
                </span>
              </div>
              <p className="mt-2 w-44 font-mono text-[10px] leading-relaxed text-faint">
                Actual size, exactly as it appears in the rail.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

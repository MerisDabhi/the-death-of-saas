import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const BOOKING_EMAIL = 'merisdabhi00@gmail.com';

interface Slot {
  slot_id: number;
  rail: 'left' | 'right';
  rank: number;
  weekly_cents: number;
  monthly_cents: number;
  taken: boolean;
  free_at: string | null;
}

const usd = (cents: number) => `$${Math.round(cents / 100)}`;
const RANK_WORD: Record<number, string> = { 1: 'top', 2: 'second' };

function positionLabel(s: Slot) {
  return `${s.rail === 'left' ? 'Left' : 'Right'} rail — ${RANK_WORD[s.rank] ?? `#${s.rank}`}`;
}

function freeDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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

export default function SponsorSlots() {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [plan, setPlan] = useState<'weekly' | 'monthly'>('weekly');
  const [copied, setCopied] = useState(false);

  // Optional — only here so the email arrives complete and the preview is real.
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [url, setUrl] = useState('');

  async function load() {
    setFailed(false);
    const { data, error } = await supabase.rpc('sponsor_availability');
    if (error || !data) {
      setFailed(true);
      return;
    }
    setSlots(data as Slot[]);
  }

  useEffect(() => {
    load();
  }, []);

  const open = useMemo(() => slots?.find((s) => s.slot_id === openId) ?? null, [slots, openId]);
  const chain = faviconChain(url);

  function mailtoFor(s: Slot) {
    const cents = plan === 'weekly' ? s.weekly_cents : s.monthly_cents;
    const subject = `Sponsor slot: ${positionLabel(s)} (${usd(cents)} / ${plan === 'weekly' ? 'week' : 'month'})`;
    const body = [
      'Hi Meris,',
      '',
      "I'd like to book a sponsor slot on The Death of SaaS.",
      '',
      `Slot:      ${positionLabel(s)}`,
      `Duration:  ${plan === 'weekly' ? '1 week' : '1 month'}`,
      `Price:     ${usd(cents)}`,
      '',
      `Tool name: ${name || '(your tool name)'}`,
      `One-liner: ${tagline || '(one short line, up to 80 characters)'}`,
      `Link:      ${url || '(https://yoursite.com)'}`,
      '',
      'Let me know how to pay and when it can go live.',
      '',
      'Thanks!',
    ].join('\n');
    return `mailto:${BOOKING_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(BOOKING_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the address is printed on the button anyway */
    }
  }

  if (failed) {
    return (
      <div className="rounded-xl border border-hair bg-card p-6 text-center">
        <p className="text-[14px] text-on-surface-variant">Could not load slot availability.</p>
        <button onClick={load} className="btn-ghost mt-3 !text-[13px]">Try again</button>
        <p className="mt-3 font-mono text-[11px] text-faint">
          Or just email{' '}
          <a href={`mailto:${BOOKING_EMAIL}`} className="text-primary no-underline hover:underline">
            {BOOKING_EMAIL}
          </a>
        </p>
      </div>
    );
  }

  if (!slots) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl border border-hair bg-surface-container/50" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((s, i) => {
          const isOpen = s.slot_id === openId;
          return (
            <button
              key={s.slot_id}
              onClick={() => setOpenId(isOpen ? null : s.slot_id)}
              aria-expanded={isOpen}
              className={[
                'rounded-xl border p-4 text-left transition-all',
                s.taken
                  ? 'border-hair bg-card opacity-60'
                  : isOpen
                    ? 'border-primary/60 bg-primary/[0.06] shadow-lift'
                    : 'border-hair bg-card hover:border-hair-strong hover:shadow-lift',
              ].join(' ')}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[14px] font-semibold text-on-surface">{positionLabel(s)}</span>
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
                  {usd(s.weekly_cents)}
                </span>
                <span className="font-mono text-[11px] text-faint">/ week</span>
                <span className="font-mono text-[11px] text-faint">
                  · {usd(s.monthly_cents)} / month
                </span>
              </div>

              <div className="mt-2.5 inline-flex items-center gap-1 font-mono text-[10.5px] text-faint">
                {s.taken ? (
                  <>free again {freeDate(s.free_at) ?? 'soon'}</>
                ) : (
                  <>
                    {isOpen ? 'hide details' : 'see full details'}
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
              <div className="label">how long</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(['weekly', 'monthly'] as const).map((p) => {
                  const cents = p === 'weekly' ? open.weekly_cents : open.monthly_cents;
                  const active = plan === p;
                  return (
                    <button
                      key={p}
                      onClick={() => setPlan(p)}
                      aria-pressed={active}
                      className={[
                        'rounded-lg border px-3.5 py-2 text-left transition-colors',
                        active ? 'border-primary bg-primary/10' : 'border-hair bg-card hover:border-hair-strong',
                      ].join(' ')}
                    >
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-faint">
                        {p === 'weekly' ? '1 week' : '4 weeks'}
                      </span>
                      <span className="tnum text-[15px] font-semibold text-on-surface">{usd(cents)}</span>
                      {p === 'monthly' && (
                        <span className="ml-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-primary">
                          save 25%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="label mt-6">what you get</div>
              <ul className="mt-2 flex flex-col gap-2">
                {[
                  'Your logo, name and one line of pitch in this exact rail position.',
                  'Shown on every content page — the list, each verdict, compare, graveyard, timeline, stats.',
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

              <div className="label mt-6">your card — optional, fills in the email</div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 40))}
                  placeholder="Tool name"
                  aria-label="Tool name"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50"
                />
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yoursite.com"
                  aria-label="Link"
                  inputMode="url"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50"
                />
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value.slice(0, 80))}
                  placeholder="One line about what it does"
                  aria-label="One-line pitch"
                  className="rounded-lg border border-hair bg-card px-3 py-2 text-[13.5px] outline-none placeholder:text-faint focus:border-primary/50 sm:col-span-2"
                />
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a href={mailtoFor(open)} className="btn-primary !text-[13px]">
                  <span className="material-symbols-outlined text-[16px]">mail</span>
                  Email to book this slot
                </a>
                <button onClick={copyEmail} className="btn-ghost !text-[13px]">
                  <span className="material-symbols-outlined text-[15px]">
                    {copied ? 'check' : 'content_copy'}
                  </span>
                  {copied ? 'Copied!' : BOOKING_EMAIL}
                </button>
              </div>
              <p className="mt-3 max-w-prose font-mono text-[11px] leading-relaxed text-faint">
                The button opens your mail app with the slot, the dates and your details already
                written out. Meris replies with payment details and puts the card live once it
                clears — usually the same day.
              </p>
            </div>

            <div className="lg:pt-1">
              <div className="label">live preview</div>
              <div className="mt-2 flex h-36 w-44 flex-col gap-2 rounded-xl border border-hair bg-card p-4">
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
                <p className="line-clamp-3 text-[11.5px] leading-relaxed text-on-surface-variant">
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

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

const ENDPOINT = `${import.meta.env.PUBLIC_SUPABASE_URL}/functions/v1/sponsor-checkout`;

const NAME_MAX = 40;
const TAGLINE_MAX = 80;

type Plan = 'weekly' | 'monthly';

interface Slot {
  slot_id: number;
  rail: 'left' | 'right';
  rank: number;
  weekly_cents: number;
  monthly_cents: number;
  taken: boolean;
  free_at: string | null;
}

const RANKS = ['top', 'second', 'third', 'fourth', 'fifth', 'sixth'];

function positionLabel(s: Slot) {
  const rail = s.rail === 'left' ? 'Left rail' : 'Right rail';
  return `${rail} · ${RANKS[s.rank - 1] ?? `#${s.rank}`}`;
}

function money(cents: number) {
  // Whole dollars read cleaner in the rail; anything with cents keeps them.
  const d = cents / 100;
  return Number.isInteger(d) ? `$${d}` : `$${d.toFixed(2)}`;
}

function freeDate(iso: string | null) {
  if (!iso) return 'soon';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'soon';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Bare hostname the icon services can resolve — mirrors logoHost in data/apps. */
function hostOf(url: string): string | null {
  const raw = url.trim();
  if (!raw) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.hostname.replace(/^www\./, '').toLowerCase() || null;
  } catch {
    return null;
  }
}

function iconSources(host: string) {
  return [
    `https://icons.duckduckgo.com/ip3/${host}.ico`,
    `https://www.google.com/s2/favicons?sz=128&domain=${host}`,
    `https://icon.horse/icon/${host}`,
  ];
}

function isValidUrl(url: string) {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Favicon with the DuckDuckGo → Google → icon.horse fallback chain. */
function PreviewIcon({ host }: { host: string | null }) {
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [host]);

  const sources = host ? iconSources(host) : [];
  const src = sources[i];

  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-md border border-hair bg-surface-container">
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-contain p-1"
          onError={() => setI((n) => n + 1)}
        />
      ) : (
        <span className="material-symbols-outlined text-[15px] text-faint">public</span>
      )}
    </span>
  );
}

function StepHead({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="tnum font-mono text-[11px] font-bold text-primary">
        {String(n).padStart(2, '0')}
      </span>
      <h3 className="font-display text-[19px] leading-none text-on-surface">{title}</h3>
      {hint && <span className="hidden font-mono text-[11px] text-faint sm:inline">{hint}</span>}
    </div>
  );
}

export default function SponsorBooking() {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [slotId, setSlotId] = useState<number | null>(null);
  const [plan, setPlan] = useState<Plan>('weekly');

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const railRef = useRef<HTMLDivElement | null>(null);

  async function loadSlots() {
    setLoadError(false);
    const { data, error } = await supabase.rpc('sponsor_availability');
    if (error || !data) {
      setSlots(null);
      setLoadError(true);
      return;
    }
    setSlots(data as Slot[]);
  }

  useEffect(() => {
    void loadSlots();
  }, []);

  const selected = useMemo(
    () => slots?.find((s) => s.slot_id === slotId) ?? null,
    [slots, slotId]
  );

  const host = hostOf(url);

  const errors = {
    name: name.trim() ? '' : 'Required.',
    tagline: tagline.trim() ? '' : 'Required.',
    url: !url.trim() ? 'Required.' : isValidUrl(url) ? '' : 'Needs a full http:// or https:// link.',
    email: !email.trim() ? 'Required.' : EMAIL_RE.test(email.trim()) ? '' : "That doesn't look like an email.",
  };
  const formValid = !Object.values(errors).some(Boolean);
  const canSubmit = Boolean(selected) && !selected?.taken && formValid && !submitting;

  // Monthly is 3x the weekly rate for 4 weeks — surface the discount, don't assume it.
  const savingPct = selected
    ? Math.max(0, Math.round((1 - selected.monthly_cents / (selected.weekly_cents * 4)) * 100))
    : 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit || !selected) {
      setTouched({ name: true, tagline: true, url: true, email: true });
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slot_id: selected.slot_id,
          plan,
          name: name.trim(),
          tagline: tagline.trim(),
          url: url.trim(),
          email: email.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(body?.error || 'Checkout could not start — please try again.');
        // 409 means someone booked the slot mid-form; the grid must catch up.
        if (res.status === 409) {
          setSlotId(null);
          void loadSlots();
          railRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        setSubmitting(false);
        return;
      }
      window.location.href = body.checkout_url;
    } catch {
      setSubmitError('Network error — please try again.');
      setSubmitting(false);
    }
  }

  const field =
    'w-full rounded-lg border border-hair bg-card px-3.5 py-2.5 text-[14px] outline-none transition-all placeholder:text-faint focus:border-primary/50 focus:shadow-glow';

  return (
    <form onSubmit={submit} className="flex flex-col gap-10">
      {/* ---- step 1: the slot ---- */}
      <section ref={railRef} className="flex flex-col gap-4">
        <StepHead n={1} title="Pick a slot" hint="live availability" />

        {loadError && (
          <div className="rounded-xl border border-hair bg-card p-5">
            <p className="text-[14px] text-on-surface-variant">
              Could not load availability just now.
            </p>
            <button type="button" onClick={() => void loadSlots()} className="btn-ghost mt-4 !text-[13px]">
              <span className="material-symbols-outlined text-[15px]">refresh</span>
              Try again
            </button>
          </div>
        )}

        {!slots && !loadError && (
          <div className="grid gap-3 sm:grid-cols-2" aria-busy="true" aria-live="polite">
            <span className="sr-only">Loading availability…</span>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[124px] animate-pulse rounded-xl border border-hair bg-surface-container/60" />
            ))}
          </div>
        )}

        {slots && slots.length === 0 && (
          <div className="rounded-xl border border-dashed border-hair p-6 text-center">
            <p className="font-mono text-[12.5px] text-on-surface-variant">
              Every slot is spoken for right now. Email us and we will hold the next one.
            </p>
          </div>
        )}

        {slots && slots.length > 0 && (
          <div role="radiogroup" aria-label="Sponsor slot" className="grid gap-3 sm:grid-cols-2">
            {slots.map((s, i) => {
              const on = s.slot_id === slotId;
              const best = i === 0;
              return (
                <button
                  key={s.slot_id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-disabled={s.taken}
                  disabled={s.taken}
                  onClick={() => setSlotId(s.slot_id)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition-all ${
                    s.taken
                      ? 'cursor-not-allowed border-hair bg-surface-container/40 opacity-55'
                      : on
                        ? 'border-primary/60 bg-primary/[0.07] shadow-glow'
                        : 'border-hair bg-card hover:border-hair-strong hover:bg-card-hover'
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-on-surface-variant">
                      {positionLabel(s)}
                    </span>
                    {best && !s.taken && (
                      <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-primary">
                        most visible
                      </span>
                    )}
                    {s.taken && (
                      <span className="material-symbols-outlined shrink-0 text-[15px] text-faint">lock</span>
                    )}
                  </div>

                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="tnum font-display text-[30px] leading-none text-primary">
                      {money(s.weekly_cents)}
                    </span>
                    <span className="font-mono text-[11.5px] text-faint">/week</span>
                  </div>
                  <span className="tnum mt-1.5 font-mono text-[11.5px] text-on-surface-variant">
                    {money(s.monthly_cents)}/month
                  </span>

                  {s.taken && (
                    <span className="mt-3 font-mono text-[11px] text-faint">
                      Booked — free again {freeDate(s.free_at)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ---- step 2: the plan ---- */}
      <section className="flex flex-col gap-4">
        <StepHead n={2} title="Weekly or monthly" />
        <div role="radiogroup" aria-label="Billing plan" className="grid gap-3 sm:grid-cols-2">
          {(['weekly', 'monthly'] as Plan[]).map((p) => {
            const on = plan === p;
            const cents = selected ? (p === 'weekly' ? selected.weekly_cents : selected.monthly_cents) : null;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPlan(p)}
                className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all ${
                  on
                    ? 'border-primary/60 bg-primary/[0.07]'
                    : 'border-hair bg-card hover:border-hair-strong hover:bg-card-hover'
                }`}
              >
                <span className="min-w-0">
                  <span className="block font-mono text-[12px] uppercase tracking-[0.12em] text-on-surface">
                    {p === 'weekly' ? '1 week' : '4 weeks'}
                  </span>
                  <span className="tnum mt-1.5 block font-display text-[24px] leading-none text-primary">
                    {cents === null ? '—' : money(cents)}
                  </span>
                </span>
                {p === 'monthly' && savingPct > 0 && (
                  <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-primary">
                    save {savingPct}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="font-mono text-[11.5px] text-faint">
          {selected
            ? 'Four weeks of placement priced as three — the monthly rate is the cheaper way in.'
            : 'Pick a slot above to see the prices for it.'}
        </p>
      </section>

      {/* ---- step 3: the card ---- */}
      <section className="flex flex-col gap-4">
        <StepHead n={3} title="Your card" />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex min-w-0 flex-col gap-5">
            <label className="flex flex-col gap-2">
              <span className="flex items-baseline justify-between gap-2">
                <span className="label">Tool name *</span>
                <span className="tnum font-mono text-[10px] text-faint">
                  {name.length}/{NAME_MAX}
                </span>
              </span>
              <input
                id="sb-name"
                type="text"
                required
                maxLength={NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                placeholder="e.g. Linear"
                aria-invalid={Boolean(touched.name && errors.name)}
                className={field}
              />
              {touched.name && errors.name && (
                <span className="font-mono text-[11px] text-killed">{errors.name}</span>
              )}
            </label>

            <label className="flex flex-col gap-2">
              <span className="flex items-baseline justify-between gap-2">
                <span className="label">One-line pitch *</span>
                <span className="tnum font-mono text-[10px] text-faint">
                  {tagline.length}/{TAGLINE_MAX}
                </span>
              </span>
              <input
                id="sb-tagline"
                type="text"
                required
                maxLength={TAGLINE_MAX}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, tagline: true }))}
                placeholder="Issue tracking that stays out of the way"
                aria-invalid={Boolean(touched.tagline && errors.tagline)}
                className={field}
              />
              {touched.tagline && errors.tagline && (
                <span className="font-mono text-[11px] text-killed">{errors.tagline}</span>
              )}
            </label>

            <label className="flex flex-col gap-2">
              <span className="label">Link *</span>
              <input
                id="sb-url"
                type="url"
                required
                inputMode="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, url: true }))}
                placeholder="https://linear.app"
                aria-invalid={Boolean(touched.url && errors.url)}
                className={field}
              />
              {touched.url && errors.url && (
                <span className="font-mono text-[11px] text-killed">{errors.url}</span>
              )}
            </label>

            <label className="flex flex-col gap-2">
              <span className="label">Email for the receipt *</span>
              <input
                id="sb-email"
                type="email"
                required
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                placeholder="you@yourtool.com"
                aria-invalid={Boolean(touched.email && errors.email)}
                className={field}
              />
              {touched.email && errors.email && (
                <span className="font-mono text-[11px] text-killed">{errors.email}</span>
              )}
            </label>
          </div>

          {/* live preview — the actual rail card, at rail width */}
          <div className="flex flex-col items-start gap-3 lg:items-center">
            <span className="label">live preview</span>
            <div className="w-full overflow-hidden rounded-xl border border-dashed border-hair bg-surface-container-low p-5 lg:w-auto">
              <div className="flex flex-col items-center gap-2">
                <span className="label">sponsored</span>
                <div className="flex w-44 flex-col gap-2.5 rounded-xl border border-primary/40 bg-primary/[0.06] p-4 shadow-lift">
                  <div className="flex items-center gap-2">
                    <PreviewIcon host={host} />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-on-surface">
                      {name.trim() || 'Your tool'}
                    </span>
                  </div>
                  <p className="clamp-3 text-[11.5px] leading-relaxed text-on-surface-variant">
                    {tagline.trim() || 'Your one-line pitch lands right here.'}
                  </p>
                  <span className="truncate font-mono text-[10px] text-primary">
                    {host || 'yourtool.com'}
                  </span>
                </div>
              </div>
              <p className="mt-4 max-w-[16rem] text-center font-mono text-[10.5px] leading-relaxed text-faint">
                Exactly how it renders in the rail, on every page of the archive.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---- step 4: pay ---- */}
      <section className="flex flex-col gap-4">
        <StepHead n={4} title="Checkout" />
        <div className="rounded-xl border border-hair bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <span className="font-mono text-[12px] text-on-surface-variant">
              {selected ? positionLabel(selected) : 'No slot selected'} ·{' '}
              {plan === 'weekly' ? '1 week' : '4 weeks'}
            </span>
            <span className="tnum font-display text-[28px] leading-none text-primary">
              {selected ? money(plan === 'weekly' ? selected.weekly_cents : selected.monthly_cents) : '—'}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button type="submit" disabled={!canSubmit} className="btn-primary disabled:opacity-50">
              {submitting ? (
                <>
                  <span className="material-symbols-outlined animate-spin text-[15px]">progress_activity</span>
                  Starting checkout…
                </>
              ) : (
                'Continue to payment'
              )}
            </button>
            <p className="font-mono text-[11px] text-faint">
              Card handled by our payment provider. Your slot goes live once it clears.
            </p>
          </div>

          {submitError && (
            <p role="alert" className="mt-4 font-mono text-[12px] text-killed">
              {submitError}
            </p>
          )}
        </div>
      </section>
    </form>
  );
}

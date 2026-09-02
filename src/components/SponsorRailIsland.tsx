import { useEffect, useState } from 'react';
import type { RailSlot, SlotPrice } from '../lib/sponsors';
import { usd } from '../lib/sponsors';

/** Favicon chain, same three sources the rest of the site uses. */
function railLogoSources(domain: string | null): string[] {
  if (!domain) return [];
  const h = domain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase();
  if (!h) return [];
  return [
    `https://icons.duckduckgo.com/ip3/${h}.ico`,
    `https://www.google.com/s2/favicons?sz=128&domain=${h}`,
    `https://icon.horse/icon/${h}`,
  ];
}

function SponsorLogo({ domain, name }: { domain: string | null; name: string }) {
  const chain = railLogoSources(domain);
  if (!chain.length) return null;
  return (
    <span className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-hair bg-card text-[11px] font-semibold text-on-surface-variant">
      {name.slice(0, 1).toUpperCase()}
      <img
        src={chain[0]}
        alt=""
        loading="lazy"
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
    </span>
  );
}

const CARD = 'w-44 rounded-xl flex flex-col no-underline transition-all border';

export default function SponsorRailIsland({
  side,
  initial,
  prices,
}: {
  side: 'left' | 'right';
  initial: RailSlot[];
  prices: Record<number, SlotPrice>;
}) {
  const [slots, setSlots] = useState<RailSlot[]>(initial);

  // The site is a static build, so the server-rendered rail is a snapshot from
  // the last deploy. Re-read it once on mount so a slot bought since then shows
  // up immediately instead of waiting for a rebuild.
  useEffect(() => {
    const url = import.meta.env.PUBLIC_SUPABASE_URL as string;
    const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string;
    if (!url || !key) return;
    let cancelled = false;
    fetch(`${url}/rest/v1/rpc/sponsor_rail`, {
      method: 'POST',
      headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: '{}',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (!cancelled && Array.isArray(rows) && rows.length) setSlots(rows as RailSlot[]);
      })
      .catch(() => {
        /* keep the build-time snapshot */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const mine = slots.filter((s) => s.rail === side).sort((a, b) => a.rank - b.rank);
  if (!mine.length) return null;

  // Only the first unsold slot gets the loud pitch; the rest stay quiet.
  const firstOpen = mine.find((s) => !s.name)?.slot_id;

  return (
    <aside
      // 1400px, not Tailwind's 2xl (1536px): a 1440/1512 laptop at 100% zoom
      // sits just under 2xl, which hid the rails on the most common desktop
      // width there is. Below 1400 there is no honest room beside the content.
      // Explicit column placement, because <astro-island> is display:contents —
      // when this component returns null it contributes no grid item at all, and
      // auto-placement then slides the page content into a 11rem rail track.
      className={[
        'hidden min-[1400px]:flex flex-col gap-3 w-44 shrink-0 sticky top-24 self-start',
        side === 'left' ? 'items-end min-[1400px]:col-start-1' : 'items-start min-[1400px]:col-start-3',
      ].join(' ')}
      aria-label={`${side} sponsor rail`}
    >
      <span className="label">sponsored</span>

      {mine.map((s) => {
        if (s.name && s.url) {
          // Paid placement: rel="sponsored" keeps this an honest, declared ad link.
          return (
            <a
              key={s.slot_id}
              href={s.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className={`${CARD} group h-36 items-start justify-start gap-2.5 border-hair bg-card p-4 hover:border-hair-strong hover:shadow-lift`}
            >
              <div className="flex w-full items-center gap-2">
                <SponsorLogo domain={s.logo_domain} name={s.name} />
                <span className="truncate text-[13px] font-semibold text-on-surface">{s.name}</span>
              </div>
              <p className="line-clamp-3 text-left text-[11.5px] leading-relaxed text-on-surface-variant">
                {s.tagline}
              </p>
              <span className="mt-auto inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-faint transition-colors group-hover:text-primary">
                visit
                <span className="material-symbols-outlined text-[11px]">open_in_new</span>
              </span>
            </a>
          );
        }

        // `usd` returns null rather than "$NaN" when the price is missing, so
        // the card falls back to copy that promises nothing instead.
        const price = usd(prices[s.slot_id]?.monthly_cents);
        const accent = s.slot_id === firstOpen;

        // The loud card is a pitch and gets the price; the quiet ones are a
        // single muted line, so three empty slots do not shout three times.
        if (!accent) {
          return (
            <a
              key={s.slot_id}
              href="/sponsor"
              className={`${CARD} items-center justify-center gap-1.5 border-dashed border-hair px-3 py-3 text-center text-faint hover:border-hair-strong hover:text-on-surface-variant`}
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.14em]">open slot</span>
              {price && <span className="font-mono text-[10px] opacity-70">{price}/mo</span>}
            </a>
          );
        }

        return (
          <a
            key={s.slot_id}
            href="/sponsor"
            className={`${CARD} group gap-3 border-primary/35 bg-primary/[0.06] p-4 text-left hover:border-primary/60 hover:bg-primary/[0.09] hover:shadow-lift`}
          >
            <div>
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-primary">
                this slot is free
              </span>
              <p className="mt-1.5 font-display text-[17px] leading-[1.15] text-on-surface">
                Your tool, here.
              </p>
              <p className="mt-1.5 text-[11.5px] leading-snug text-on-surface-variant">
                Beside every verdict, for people auditing their stack.
              </p>
            </div>

            <div className="flex items-end justify-between gap-2 border-t border-primary/20 pt-2.5">
              {price ? (
                <span className="flex items-baseline gap-1">
                  <span className="tnum font-display text-[20px] leading-none text-on-surface">
                    {price}
                  </span>
                  <span className="font-mono text-[9px] text-faint">/mo</span>
                </span>
              ) : (
                <span className="font-mono text-[10px] text-faint">see prices</span>
              )}
              <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-primary">
                book
                <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
              </span>
            </div>
          </a>
        );
      })}
    </aside>
  );
}

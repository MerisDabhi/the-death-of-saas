import { useEffect, useState } from 'react';
import type { RailSlot, SlotPrice } from '../lib/sponsors';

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
  const initial = name.slice(0, 1).toUpperCase();
  return (
    <span className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-[7px] bg-surface-container text-[10.5px] font-semibold text-on-surface-variant ring-1 ring-inset ring-hair">
      {initial}
      {chain.length > 0 && (
        <img
          src={chain[0]}
          alt=""
          loading="lazy"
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
  );
}

/**
 * A hairline that fades out at both ends, sitting on the card's top edge.
 * Cheap, but it is most of what separates a card that looks moulded from a
 * card that looks like a div with a border.
 */
function TopGloss() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-hair-strong to-transparent"
    />
  );
}

const usd = (cents: number) => `$${Math.round(cents / 100)}`;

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
  const [rates, setRates] = useState(prices);

  // The site is a static build, so the server-rendered rail is a snapshot from
  // the last deploy. Re-read it once on mount so a slot bought since then shows
  // up immediately instead of waiting for a rebuild.
  useEffect(() => {
    const url = import.meta.env.PUBLIC_SUPABASE_URL as string;
    const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string;
    if (!url || !key) return;
    let cancelled = false;

    const rpc = (name: string) =>
      fetch(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: '{}',
      }).then((r) => (r.ok ? r.json() : null));

    rpc('sponsor_rail')
      .then((rows) => {
        if (!cancelled && Array.isArray(rows) && rows.length) setSlots(rows as RailSlot[]);
      })
      .catch(() => {
        /* keep the build-time snapshot */
      });

    // Prices are baked in at build time, so a build that could not reach
    // Supabase would leave every open slot priceless until the next deploy.
    // Only fetch when that actually happened — this runs on every page of the
    // site, and the normal case already has the numbers.
    if (Object.keys(prices).length === 0) {
      rpc('sponsor_availability')
        .then((rows) => {
          if (cancelled || !Array.isArray(rows)) return;
          const map: Record<number, SlotPrice> = {};
          for (const r of rows as SlotPrice[]) map[r.slot_id] = r;
          if (Object.keys(map).length) setRates(map);
        })
        .catch(() => {
          /* the slot still links to /sponsor, which shows the price */
        });
    }

    return () => {
      cancelled = true;
    };
  }, [prices]);

  const mine = slots.filter((s) => s.rail === side).sort((a, b) => a.rank - b.rank);
  if (!mine.length) return null;

  // Only the topmost unsold slot makes a pitch. The rest stay almost silent —
  // three shouting placeholders down one edge reads as an ad farm, not a
  // sponsorship.
  const firstOpen = mine.find((s) => !s.name)?.slot_id;

  return (
    <aside
      // 1400px, not Tailwind's 2xl (1536px): a 1440/1512 laptop at 100% zoom
      // sits just under 2xl, which hid the rails on the most common desktop
      // width there is. Below 1400 there is no honest room beside the content.
      className={[
        'hidden min-[1400px]:flex flex-col gap-2.5 w-44 shrink-0 sticky top-24 self-start',
        side === 'left' ? 'items-end' : 'items-start',
      ].join(' ')}
      aria-label={`${side} sponsor rail`}
    >
      <div className="flex w-44 items-center gap-2">
        <span className="label !tracking-[0.22em]">sponsored</span>
        <span aria-hidden="true" className="h-px flex-1 bg-hair" />
      </div>

      {mine.map((s) => {
        if (s.name && s.url) {
          // Paid placement: rel="sponsored" keeps this an honest, declared ad link.
          return (
            <a
              key={s.slot_id}
              href={s.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="group relative flex w-44 flex-col gap-2 rounded-[13px] border border-hair bg-card p-3.5 no-underline transition-all duration-200 hover:-translate-y-px hover:border-hair-strong hover:shadow-lift"
            >
              <TopGloss />

              <div className="flex w-full items-center gap-2">
                <SponsorLogo domain={s.logo_domain} name={s.name} />
                <span className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-on-surface">
                  {s.name}
                </span>
              </div>

              <p className="line-clamp-5 text-left text-[11.5px] leading-[1.5] text-on-surface-variant">
                {s.tagline}
              </p>

              <span className="mt-0.5 flex w-full items-center justify-between gap-2 border-t border-hair pt-2">
                <span className="truncate font-mono text-[10px] tracking-tight text-faint transition-colors group-hover:text-on-surface-variant">
                  {s.logo_domain}
                </span>
                <span className="material-symbols-outlined shrink-0 text-[13px] text-faint transition-all duration-200 group-hover:translate-x-px group-hover:text-primary">
                  arrow_outward
                </span>
              </span>
            </a>
          );
        }

        const price = rates[s.slot_id];
        const lead = s.slot_id === firstOpen;

        return (
          <a
            key={s.slot_id}
            href="/sponsor"
            className={[
              'group relative flex w-44 flex-col items-center justify-center gap-1 rounded-[13px]',
              'border border-dashed px-3 py-3.5 text-center no-underline transition-all duration-200',
              lead
                ? 'border-primary/30 bg-primary/[0.035] hover:border-primary/55 hover:bg-primary/[0.07]'
                : 'border-hair hover:border-hair-strong hover:bg-card',
            ].join(' ')}
          >
            <span
              className={[
                'font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]',
                lead ? 'text-primary' : 'text-faint transition-colors group-hover:text-on-surface-variant',
              ].join(' ')}
            >
              {lead ? 'Your tool here' : 'Open slot'}
            </span>
            {price && (
              <span className="tnum font-mono text-[10.5px] text-faint">
                {usd(price.monthly_cents)}
                <span className="opacity-60"> / month</span>
              </span>
            )}
          </a>
        );
      })}
    </aside>
  );
}

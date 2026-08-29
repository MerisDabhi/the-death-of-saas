import { useEffect, useState } from 'react';
import { railHues, type RailSlot, type SlotPrice } from '../lib/sponsors';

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
  return (
    <span className="sponsor-tile relative grid h-10 w-10 place-items-center overflow-hidden rounded-[11px] text-[14px] font-semibold text-on-surface-variant shadow-[0_1px_2px_rgb(0_0_0/0.14)] ring-1 ring-inset ring-black/[0.06]">
      {name.slice(0, 1).toUpperCase()}
      {chain.length > 0 && (
        <img
          src={chain[0]}
          alt=""
          loading="lazy"
          className="sponsor-tile absolute inset-0 h-full w-full object-contain p-1.5"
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
    // Supabase would leave the open slot priceless until the next deploy.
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
          /* the Advertise link still goes to /sponsor, which shows the price */
        });
    }

    return () => {
      cancelled = true;
    };
  }, [prices]);

  const mine = slots.filter((s) => s.rail === side).sort((a, b) => a.rank - b.rank);
  if (!mine.length) return null;

  const sold = mine.filter((s) => s.name && s.url);
  const hues = railHues(sold.map((s) => s.logo_domain || s.name));

  // One placeholder, never three. A column of empty boxes shouting for a buyer
  // reads as an ad farm; the cheapest open slot on this rail is enough to say
  // there is inventory, and the Advertise link underneath does the rest.
  const openSlots = mine.filter((s) => !s.name);
  const cheapestOpen = openSlots.reduce<RailSlot | null>((best, s) => {
    const a = rates[s.slot_id]?.monthly_cents;
    const b = best ? rates[best.slot_id]?.monthly_cents : undefined;
    if (a === undefined) return best ?? s;
    if (b === undefined) return s;
    return a < b ? s : best;
  }, null);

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

      {sold.map((s, i) => (
        // Paid placement: rel="sponsored" keeps this an honest, declared ad link.
        <a
          key={s.slot_id}
          href={s.url!}
          target="_blank"
          rel="sponsored noopener noreferrer"
          style={{ '--sponsor-hue': hues[i] } as React.CSSProperties}
          className="sponsor-card group flex w-44 flex-col items-center gap-2.5 rounded-2xl border px-4 py-5 text-center no-underline transition-all duration-200 hover:-translate-y-px hover:shadow-lift"
        >
          <SponsorLogo domain={s.logo_domain} name={s.name!} />
          <span className="max-w-full truncate text-[13.5px] font-semibold tracking-[-0.01em] text-on-surface">
            {s.name}
          </span>
          <p className="w-full line-clamp-6 break-words text-[11.5px] leading-[1.5] text-on-surface-variant">
            {s.tagline}
          </p>
        </a>
      ))}

      {cheapestOpen && (
        <a
          href="/sponsor"
          className="group flex w-44 flex-col items-center gap-1 rounded-2xl border border-dashed border-hair px-4 py-4 text-center no-underline transition-colors duration-200 hover:border-hair-strong hover:bg-card"
        >
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-faint transition-colors group-hover:text-on-surface-variant">
            Your tool here
          </span>
          {rates[cheapestOpen.slot_id] && (
            <span className="tnum font-mono text-[10.5px] text-faint">
              from {usd(rates[cheapestOpen.slot_id].monthly_cents)}
              <span className="opacity-60"> / month</span>
            </span>
          )}
        </a>
      )}

      <a
        href="/sponsor"
        className="mt-0.5 inline-flex w-44 items-center justify-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint no-underline transition-colors hover:text-primary"
      >
        <span className="material-symbols-outlined text-[13px]">campaign</span>
        Advertise
      </a>
    </aside>
  );
}

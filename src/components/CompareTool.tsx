import { useEffect, useMemo, useState } from 'react';
import { logoUrl, VERDICT_META, type App } from '../data/apps';

const MAX = 4;

export default function CompareTool({ apps }: { apps: App[] }) {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = (p.get('tools') ?? '').split(',').filter(Boolean);
    const valid = t.filter((s) => apps.some((a) => a.slug === s)).slice(0, MAX);
    setSlugs(valid);
  }, [apps]);

  useEffect(() => {
    const url = slugs.length
      ? `${window.location.pathname}?tools=${slugs.join(',')}`
      : window.location.pathname;
    window.history.replaceState({}, '', url);
  }, [slugs]);

  const picked = useMemo(
    () => slugs.map((s) => apps.find((a) => a.slug === s)!).filter(Boolean),
    [slugs, apps]
  );

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    return apps
      .filter((a) => !slugs.includes(a.slug))
      .filter((a) => `${a.name} ${a.category}`.toLowerCase().includes(term))
      .slice(0, 8);
  }, [q, apps, slugs]);

  function add(slug: string) {
    setSlugs((s) => (s.length >= MAX ? s : [...s, slug]));
    setQ('');
    setOpen(false);
  }

  const totalSpend = picked.reduce((s, a) => s + a.price, 0);
  const cuttable = picked.filter((a) => a.verdict !== 'SURVIVED').reduce((s, a) => s + a.price, 0);

  const ROWS: { label: string; render: (a: App) => any }[] = [
    {
      label: 'Verdict',
      render: (a) => {
        const m = VERDICT_META[a.verdict];
        return (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold"
            style={{
              color: `rgb(${m.cssVar})`,
              borderColor: `rgb(${m.cssVar} / 0.35)`,
              backgroundColor: `rgb(${m.cssVar} / 0.1)`,
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: `rgb(${m.cssVar})` }} />
            {a.verdict}
          </span>
        );
      },
    },
    { label: 'Category', render: (a) => <span className="text-on-surface-variant">{a.category}</span> },
    {
      label: 'Price',
      render: (a) => (
        <span className="tnum font-mono text-on-surface">
          {a.price === 0 ? 'free' : `$${a.price}/mo`}
        </span>
      ),
    },
    {
      label: 'Per year',
      render: (a) => (
        <span className="tnum font-mono text-faint">
          {a.price === 0 ? '—' : `$${(a.price * 12).toLocaleString()}`}
        </span>
      ),
    },
    { label: 'Threatened by', render: (a) => <span className="text-on-surface-variant">{a.company}</span> },
    { label: 'Since', render: (a) => <span className="tnum font-mono text-faint">{a.date}</span> },
    {
      label: 'What replaced it',
      render: (a) => <span className="text-[13px] leading-relaxed text-on-surface-variant">{a.threat}</span>,
    },
    {
      label: 'Our read',
      render: (a) => <span className="text-[13px] leading-relaxed text-on-surface-variant">{a.tagline}</span>,
    },
    {
      label: 'Free escape hatch',
      render: (a) => {
        const free = a.alternatives.filter((x) => x.free);
        if (!free.length) return <span className="font-mono text-[12px] text-faint">none listed</span>;
        return (
          <div className="flex flex-col gap-1">
            {free.map((f) => (
              <a
                key={f.name}
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[13px] text-primary no-underline hover:underline"
              >
                {f.name}
              </a>
            ))}
          </div>
        );
      },
    },
    {
      label: 'Votes',
      render: (a) => <span className="tnum font-mono text-faint">{a.votes.toLocaleString()}</span>,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* picker */}
      <div className="relative mx-auto w-full max-w-xl">
        <span className="material-symbols-outlined pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[18px] text-faint">
          add
        </span>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          disabled={slugs.length >= MAX}
          placeholder={
            slugs.length >= MAX ? `Maximum ${MAX} tools — remove one to add another` : 'Add a tool to compare…'
          }
          className="w-full rounded-xl border border-hair bg-card py-3 pl-11 pr-4 text-[14px] outline-none
            transition-all placeholder:text-faint focus:border-primary/50 focus:shadow-glow disabled:opacity-50"
        />
        {open && results.length > 0 && (
          <ul className="absolute z-30 mt-2 max-h-80 w-full overflow-auto rounded-xl border border-hair bg-card p-1.5 shadow-lift">
            {results.map((a) => (
              <li key={a.slug}>
                <button
                  onClick={() => add(a.slug)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface-container"
                >
                  <span
                    className="grid h-6 w-6 shrink-0 place-items-center rounded border border-hair text-[10px] font-semibold text-white/80"
                    style={{ backgroundColor: a.logoBg }}
                  >
                    {a.initial}
                  </span>
                  <span className="flex-1 truncate text-[13.5px] text-on-surface">{a.name}</span>
                  <span className="font-mono text-[11px] text-faint">{a.category}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {picked.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hair py-16 text-center">
          <div className="font-display text-3xl text-faint">Nothing to compare yet</div>
          <p className="mt-2 font-mono text-[12.5px] text-on-surface-variant">
            Search above, or tick the <span className="text-on-surface">+</span> on any row in the
            death list.
          </p>
          <a href="/" className="btn-ghost mt-5 !text-[13px]">
            Browse the list
          </a>
        </div>
      ) : (
        <>
          {picked.length > 1 && (
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hair bg-hair sm:grid-cols-3">
              <div className="bg-card px-4 py-4">
                <div className="tnum font-display text-[26px] leading-none text-on-surface">
                  ${totalSpend.toLocaleString()}
                </div>
                <div className="label mt-1">combined $/mo</div>
              </div>
              <div className="bg-card px-4 py-4">
                <div className="tnum font-display text-[26px] leading-none text-primary">
                  ${cuttable.toLocaleString()}
                </div>
                <div className="label mt-1">not rated "survived"</div>
              </div>
              <div className="col-span-2 bg-card px-4 py-4 sm:col-span-1">
                <div className="tnum font-display text-[26px] leading-none text-on-surface-variant">
                  ${(cuttable * 12).toLocaleString()}
                </div>
                <div className="label mt-1">per year at risk</div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-hair">
            <table className="w-full min-w-[640px] border-collapse text-[14px]">
              <thead>
                <tr>
                  <th className="w-40 border-b border-hair bg-surface-container-low p-3 text-left align-bottom">
                    <span className="label">comparing</span>
                  </th>
                  {picked.map((a) => (
                    <th
                      key={a.slug}
                      className="min-w-[200px] border-b border-l border-hair bg-surface-container-low p-3 text-left align-bottom"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <a href={`/app/${a.slug}`} className="flex min-w-0 items-center gap-2 no-underline">
                          <span
                            className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded border border-hair text-[10px] font-semibold text-white/80"
                            style={{ backgroundColor: a.logoBg }}
                          >
                            {a.initial}
                            {logoUrl(a.domain) && (
                              <img
                                src={logoUrl(a.domain)!}
                                alt=""
                                className="absolute inset-0 h-full w-full bg-card object-contain p-1"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            )}
                          </span>
                          <span className="truncate font-medium text-on-surface">{a.name}</span>
                        </a>
                        <button
                          onClick={() => setSlugs((s) => s.filter((x) => x !== a.slug))}
                          aria-label={`Remove ${a.name}`}
                          className="material-symbols-outlined shrink-0 text-[16px] text-faint hover:text-killed"
                        >
                          close
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r, i) => (
                  <tr key={r.label} className={i % 2 ? 'bg-surface-container-low/40' : ''}>
                    <th className="border-b border-hair p-3 text-left align-top">
                      <span className="label">{r.label}</span>
                    </th>
                    {picked.map((a) => (
                      <td key={a.slug} className="border-b border-l border-hair p-3 align-top">
                        {r.render(a)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button onClick={() => setSlugs([])} className="btn-ghost !text-[13px]">
              Clear comparison
            </button>
            <button
              onClick={() => navigator.clipboard?.writeText(window.location.href)}
              className="btn-ghost !text-[13px]"
            >
              <span className="material-symbols-outlined text-[15px]">link</span>
              Copy shareable link
            </button>
          </div>
        </>
      )}
    </div>
  );
}

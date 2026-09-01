import { useEffect, useMemo, useRef, useState } from 'react';
import { logoUrl, logoFallbackChain, VERDICT_META, type App } from '../data/apps';
import { verdictCase } from '../lib/verdict';

const MAX = 4;

/** Small square logo with the DuckDuckGo → Google → icon.horse fallback chain. */
function CompareLogo({ app, size = 28 }: { app: App; size?: number }) {
  const url = logoUrl(app.domain);
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-md border border-hair text-[11px] font-semibold text-white/80"
      style={{ width: size, height: size, backgroundColor: app.logoBg }}
    >
      {app.initial}
      {url && (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full bg-card object-contain p-1"
          data-fallback={logoFallbackChain(app.domain) ?? undefined}
          onError={(e) => {
            const img = e.currentTarget;
            const chain = (img.dataset.fallback || '').split('|').filter(Boolean);
            const i = Number(img.dataset.fbi || '0');
            if (i < chain.length) {
              img.dataset.fbi = String(i + 1);
              img.src = chain[i];
              return;
            }
            img.style.display = 'none';
          }}
        />
      )}
    </span>
  );
}

// Hand-picked marquee fights — the head-to-heads people actually come to see.
// AI-vs-AI first; only rendered when both slugs exist in the dataset.
const MARQUEE: [string, string][] = [
  ['claude', 'openai-codex'],
  ['cursor', 'windsurf'],
  ['chatgpt', 'claude'],
  ['grok', 'deepseek'],
  ['claude-code', 'devin'],
  ['perplexity', 'chatgpt'],
  ['grok', 'qwen'],
  ['suno', 'udio'],
  ['midjourney', 'chatgpt'],
  ['google-gemini', 'chatgpt'],
];

export default function CompareTool({ apps }: { apps: App[] }) {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const focusPicker = () => {
    setOpen(true);
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inputRef.current?.focus();
  };

  async function copyLink() {
    const url = window.location.href;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      /* falls through to the execCommand fallback below */
    }
    if (!ok) {
      // Fallback for insecure contexts / older browsers where the async
      // Clipboard API is unavailable or blocked.
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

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
  const maxPrice = Math.max(...picked.map((a) => a.price), 1);

  // What the reader should actually do with each pick.
  const ADVICE: Record<App['verdict'], { verb: string; tone: string }> = {
    // reads as the instruction, not as a rating: "worth it" was ambiguous next
    // to a YES badge that means "yes, AI replaces this".
    KILLED: { verb: 'cancel it', tone: 'var(--c-badge-yes)' },
    WOUNDED: { verb: 'downgrade', tone: 'var(--c-badge-kinda)' },
    SURVIVED: { verb: 'keep paying', tone: 'var(--c-badge-no)' },
  };

  // Head-to-heads worth clicking: curated AI-vs-AI fights first, then the
  // classic "same category, one got replaced, one held the line" contrasts.
  const matchups = useMemo(() => {
    const bySlug = new Map(apps.map((a) => [a.slug, a]));
    const seen = new Set<string>();
    const key = (a: App, b: App) => [a.slug, b.slug].sort().join('|');
    const out: { a: App; b: App; tag: string }[] = [];

    for (const [x, y] of MARQUEE) {
      const a = bySlug.get(x);
      const b = bySlug.get(y);
      if (a && b && !seen.has(key(a, b))) {
        seen.add(key(a, b));
        out.push({ a, b, tag: 'AI vs AI' });
      }
    }

    const byCat = new Map<string, App[]>();
    for (const a of apps) {
      if (!byCat.has(a.category)) byCat.set(a.category, []);
      byCat.get(a.category)!.push(a);
    }
    const auto: { a: App; b: App; tag: string }[] = [];
    for (const [cat, list] of byCat) {
      const dead = list.filter((x) => x.verdict === 'KILLED').sort((x, y) => y.price - x.price)[0];
      const alive = list.filter((x) => x.verdict === 'SURVIVED').sort((x, y) => y.price - x.price)[0];
      if (dead && alive && !seen.has(key(dead, alive))) auto.push({ a: dead, b: alive, tag: cat });
    }
    auto.sort((x, y) => y.a.price + y.b.price - (x.a.price + x.b.price));
    for (const m of auto) {
      if (out.length >= 12) break;
      seen.add(key(m.a, m.b));
      out.push(m);
    }
    return out;
  }, [apps]);

  const ROWS: { label: string; render: (a: App) => any }[] = [
    {
      label: 'Verdict',
      render: (a) => {
        const m = VERDICT_META[a.verdict];
        return (
          <span
            className="inline-flex min-w-[6.4rem] items-center justify-center whitespace-nowrap rounded-md px-2.5 py-1.5 font-mono text-[10.5px] font-bold tracking-[0.06em]"
            style={{ backgroundColor: `rgb(${m.badgeVar})`, color: `rgb(${m.badgeInk})` }}
          >
            {m.label}
          </span>
        );
      },
    },
    {
      label: 'Why that verdict',
      render: (a) => (
        <span className="text-[13px] leading-relaxed text-on-surface-variant">
          {verdictCase(a).reason}
        </span>
      ),
    },
    {
      label: 'What to do',
      render: (a) => (
        <span className="text-[13px] font-medium leading-relaxed text-on-surface">
          {verdictCase(a).action}
        </span>
      ),
    },
    { label: 'Category', render: (a) => <span className="text-on-surface-variant">{a.category}</span> },
    {
      label: 'Price',
      render: (a) => (
        <div>
          <span className="tnum font-mono text-on-surface">
            {a.price === 0 ? 'free' : `$${a.price}/mo`}
          </span>
          {/* relative bar — see the gap, don't do the arithmetic */}
          <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(2, (a.price / maxPrice) * 100)}%`,
                background: `rgb(${VERDICT_META[a.verdict].badgeVar})`,
              }}
            />
          </span>
        </div>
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
          ref={inputRef}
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
                  <CompareLogo app={a} size={24} />
                  <span className="flex-1 truncate text-[13.5px] text-on-surface">{a.name}</span>
                  <span className="font-mono text-[11px] text-faint">{a.category}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {picked.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hair p-6 sm:p-8">
          <div className="text-center">
            <div className="font-display text-[26px] text-on-surface">Pick a fight</div>
            <p className="mx-auto mt-1.5 max-w-md font-mono text-[12.5px] text-on-surface-variant">
              Put up to {MAX} tools side by side. Or start with one of these — same category, one
              got replaced, one held the line.
            </p>
          </div>

          {/* pre-built head-to-heads: the page is never a blank box */}
          <ul className="mx-auto mt-6 flex max-w-2xl list-none flex-col gap-2 p-0">
            {matchups.map(({ a, b, tag }) => {
              const marquee = tag === 'AI vs AI';
              return (
                <li key={a.slug + b.slug}>
                  <button
                    onClick={() => setSlugs([a.slug, b.slug])}
                    className="card-i group flex w-full items-center gap-3 px-4 py-3 text-left"
                  >
                    <CompareLogo app={a} size={24} />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-on-surface">
                      {a.name}
                    </span>
                    <span className="shrink-0 font-display text-[13px] italic text-faint">vs</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-on-surface">
                      {b.name}
                    </span>
                    <CompareLogo app={b} size={24} />
                    <span
                      className={`hidden shrink-0 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] sm:block ${
                        marquee
                          ? 'border border-primary/40 bg-primary/10 text-primary'
                          : 'text-faint'
                      }`}
                    >
                      {tag}
                    </span>
                    <span className="material-symbols-outlined shrink-0 text-[16px] text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary">
                      arrow_forward
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <>
          {/* scoreboard — the answer, before the spec table.
              Columns scale to the number of cards so they sit on one line. */}
          <div
            className={`grid gap-3 grid-cols-1 sm:grid-cols-2 ${
              picked.length + (picked.length < MAX ? 1 : 0) >= 4
                ? 'md:grid-cols-4'
                : picked.length + (picked.length < MAX ? 1 : 0) === 3
                  ? 'md:grid-cols-3'
                  : 'md:grid-cols-2'
            }`}
          >
            {picked.map((a) => {
              const m = VERDICT_META[a.verdict];
              const ad = ADVICE[a.verdict];
              return (
                <div
                  key={a.slug}
                  className="relative flex flex-col rounded-xl border p-3.5"
                  style={{
                    borderColor: `rgb(${m.badgeVar} / 0.45)`,
                    background: `rgb(${m.badgeVar} / 0.07)`,
                  }}
                >
                  {/* logo + name + price */}
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={`/app/${a.slug}`}
                      className="flex min-w-0 items-center gap-2 no-underline"
                    >
                      <CompareLogo app={a} size={26} />
                      <span className="truncate text-[13.5px] font-semibold text-on-surface">
                        {a.name}
                      </span>
                    </a>
                    <span className="tnum shrink-0 font-mono text-[11.5px] text-faint">
                      {a.price === 0 ? 'free' : `$${a.price}/mo`}
                    </span>
                  </div>

                  {/* verdict + advice, then tagline */}
                  <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-2.5">
                    <div className="flex shrink-0 flex-col items-start gap-1">
                      <span
                        className="inline-flex items-center justify-center rounded-md px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.06em]"
                        style={{ backgroundColor: `rgb(${m.badgeVar})`, color: `rgb(${m.badgeInk})` }}
                      >
                        {m.label}
                      </span>
                      <span
                        className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em]"
                        style={{ color: `rgb(${ad.tone})` }}
                      >
                        → {ad.verb}
                      </span>
                    </div>
                    <p className="min-w-[8rem] flex-1 text-[12.5px] leading-relaxed text-on-surface-variant">
                      {verdictCase(a).reason}
                    </p>
                  </div>

                  {/* actions */}
                  <div
                    className="mt-3.5 flex items-center justify-between gap-2 border-t pt-2.5"
                    style={{ borderColor: `rgb(${m.badgeVar} / 0.25)` }}
                  >
                    {a.domain ? (
                      <a
                        href={`https://${a.domain}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary no-underline hover:underline"
                      >
                        Visit website
                        <span className="material-symbols-outlined text-[12px]">open_in_new</span>
                      </a>
                    ) : (
                      <span />
                    )}
                    <button
                      onClick={() => setSlugs((s) => s.filter((x) => x !== a.slug))}
                      className="inline-flex items-center gap-1 text-[11.5px] text-faint transition-colors hover:text-killed"
                    >
                      <span className="material-symbols-outlined text-[12px]">delete</span>
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}

            {picked.length < MAX && (
              <button
                onClick={focusPicker}
                className="group flex min-h-[8.5rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-hair p-3.5 text-center transition-colors hover:border-primary/50 hover:bg-surface-container/40"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full border border-hair text-faint transition-colors group-hover:border-primary/50 group-hover:text-primary">
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </span>
                <span className="font-mono text-[11px] leading-snug text-faint group-hover:text-on-surface">
                  Add another tool
                  <br />
                  to compare
                </span>
              </button>
            )}
          </div>

          {/* the receipt */}
          {picked.length > 1 && (
            <div className="rounded-xl border border-hair bg-surface-container-low p-5">
              <div className="label">the receipt</div>
              <p className="mt-2 text-[15px] leading-relaxed text-on-surface">
                You are comparing{' '}
                <span className="tnum font-semibold">${totalSpend.toLocaleString()}/mo</span> of
                software.{' '}
                {cuttable > 0 ? (
                  <>
                    <span className="tnum font-semibold" style={{ color: 'rgb(var(--c-badge-yes))' }}>
                      ${cuttable.toLocaleString()}/mo
                    </span>{' '}
                    of that is rated YES or KINDA — cancel those and you keep{' '}
                    <span className="tnum font-semibold">${(cuttable * 12).toLocaleString()}</span> a
                    year.
                  </>
                ) : (
                  <>Every one of these held the line. Nothing here is safe to cut.</>
                )}
              </p>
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
                          <CompareLogo app={a} size={28} />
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
            <button onClick={copyLink} className="btn-ghost !text-[13px]">
              <span className="material-symbols-outlined text-[15px]">
                {copied ? 'check' : 'link'}
              </span>
              {copied ? 'Link copied!' : 'Copy shareable link'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

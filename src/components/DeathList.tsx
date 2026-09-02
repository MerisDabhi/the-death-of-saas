import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { logoUrl, logoFallbackChain, VERDICT_META, type App, type Verdict } from '../data/apps';
import { castVote, votedSlugs } from '../lib/vote';
import { verdictCase } from '../lib/verdict';

type SortKey = 'votes' | 'price' | 'date' | 'name' | 'brutal';
type View = 'rows' | 'cards';

interface Props {
  apps: App[];
  categories: { name: string; icon: string; color: string }[];
  /** hide the intro controls when embedded in a hub page */
  compact?: boolean;
  /** preset filters for hub pages */
  lockCategory?: string;
  lockCompany?: string;
}

const PAGE = 40;
const TYPE_WORDS = ['Jasper', 'Grammarly', 'Notion', 'Tableau', 'Figma', 'Zapier'];

const SORT_LABEL: Record<SortKey, string> = {
  brutal: 'most brutal',
  votes: 'most voted',
  date: 'newest kill',
  price: 'priciest',
  name: 'A → Z',
};

/* ------------------------------------------------------------------ utils */

function readParams() {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

/**
 * URL params are hand-typed and shared, so they get matched case-insensitively
 * against the values that actually exist. An unrecognised one is dropped rather
 * than applied: `?verdict=killed` used to set the filter to a string no row can
 * equal, which rendered "no casualties" over a full dataset with nothing on
 * screen to explain why.
 */
function pick<T extends string>(raw: string | null, allowed: readonly T[]): T | null {
  if (!raw) return null;
  const hit = allowed.find((v) => v.toLowerCase() === raw.trim().toLowerCase());
  return hit ?? null;
}

const VERDICTS = ['KILLED', 'WOUNDED', 'SURVIVED'] as const;
const VIEWS = ['rows', 'cards'] as const;

function brutality(a: App) {
  const w = a.verdict === 'KILLED' ? 3 : a.verdict === 'WOUNDED' ? 2 : 1;
  return w * 1000 + a.price;
}

/* ================================================================== list */

export default function DeathList({
  apps,
  categories,
  compact = false,
  lockCategory,
  lockCompany,
}: Props) {
  // These start at their defaults on both the server and the client's first
  // render, and the URL is applied in an effect below. Reading the query string
  // during render made the client's first paint disagree with the server's HTML
  // on any filtered URL, which is a hydration mismatch (React error #418).
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(lockCategory ?? null);
  const [verdict, setVerdict] = useState<Verdict | 'ALL'>('ALL');
  const [company, setCompany] = useState<string | null>(lockCompany ?? null);
  const [sort, setSort] = useState<SortKey>('brutal');
  const [view, setView] = useState<View>('rows');
  const [hydrated, setHydrated] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [placeholder, setPlaceholder] = useState('Search 500+ tools…');
  const [cursor, setCursor] = useState(-1);
  const [showAllCats, setShowAllCats] = useState(false);
  const [copied, setCopied] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // ---- voting -------------------------------------------------------
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [voting, setVoting] = useState<string | null>(null);

  useEffect(() => {
    setVoteCounts(Object.fromEntries(apps.map((a) => [a.slug, a.votes])));
  }, [apps]);
  useEffect(() => setVoted(new Set(votedSlugs())), []);

  const handleVote = useCallback(
    async (e: React.MouseEvent | React.KeyboardEvent, slug: string) => {
      e.preventDefault();
      e.stopPropagation();
      if (voted.has(slug) || voting) return;
      setVoting(slug);
      setVoteCounts((c) => ({ ...c, [slug]: (c[slug] ?? 0) + 1 }));
      setVoted((s) => new Set(s).add(slug));
      try {
        const n = await castVote(slug);
        if (n != null) setVoteCounts((c) => ({ ...c, [slug]: n }));
      } catch {
        setVoteCounts((c) => ({ ...c, [slug]: (c[slug] ?? 1) - 1 }));
        setVoted((s) => {
          const next = new Set(s);
          next.delete(slug);
          return next;
        });
      } finally {
        setVoting(null);
      }
    },
    [voted, voting]
  );

  // ---- compare tray --------------------------------------------------
  const [picked, setPicked] = useState<string[]>([]);
  const togglePick = useCallback((e: React.MouseEvent, slug: string) => {
    e.preventDefault();
    e.stopPropagation();
    setPicked((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : [...p, slug].slice(-4)));
  }, []);

  // ---- URL → state, once, after hydration -----------------------------
  useEffect(() => {
    const p = readParams();
    const q = p.get('q');
    if (q) setQuery(q);

    const v = pick(p.get('verdict'), VERDICTS);
    if (v) setVerdict(v);

    const sk = pick(p.get('sort'), Object.keys(SORT_LABEL) as SortKey[]);
    if (sk) setSort(sk);

    const vw = pick(p.get('view'), VIEWS);
    if (vw) setView(vw);

    if (!lockCategory) {
      const c = pick(
        p.get('cat'),
        categories.map((x) => x.name)
      );
      if (c) setCategory(c);
    }
    if (!lockCompany) {
      const co = pick(
        p.get('co'),
        Array.from(new Set(apps.map((a) => a.company)))
      );
      if (co) setCompany(co);
    }
    setHydrated(true);
    // Deliberately once: this seeds state from the URL, and the effect below
    // owns the URL from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- state → URL ----------------------------------------------------
  useEffect(() => {
    if (typeof window === 'undefined' || !hydrated) return;
    const p = new URLSearchParams();
    if (query) p.set('q', query);
    if (category && !lockCategory) p.set('cat', category);
    if (verdict !== 'ALL') p.set('verdict', verdict);
    if (company && !lockCompany) p.set('co', company);
    if (sort !== 'brutal') p.set('sort', sort);
    if (view !== 'rows') p.set('view', view);
    const qs = p.toString();
    const next = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState({}, '', next);
  }, [hydrated, query, category, verdict, company, sort, view, lockCategory, lockCompany]);

  useEffect(() => setLimit(PAGE), [query, category, verdict, company, sort]);

  // ---- keyboard ------------------------------------------------------
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing =
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        document.activeElement instanceof HTMLSelectElement;

      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      if (e.key === 'Escape') {
        if (document.activeElement === inputRef.current) inputRef.current?.blur();
        setCursor(-1);
        return;
      }
      if (typing) return;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((c) => Math.min(c + 1, limit - 1));
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => Math.max(c - 1, 0));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [limit]);

  useEffect(() => {
    if (cursor < 0 || !listRef.current) return;
    const el = listRef.current.querySelectorAll('[data-row]')[cursor] as HTMLElement | undefined;
    el?.focus();
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  // ---- typewriter placeholder ---------------------------------------
  useEffect(() => {
    if (query || compact) return;
    let wordIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const word = TYPE_WORDS[wordIdx];
      charIdx += deleting ? -1 : 1;
      setPlaceholder(`Search “${word.slice(0, charIdx)}”`);
      let delay = deleting ? 40 : 90;
      if (!deleting && charIdx === word.length) {
        delay = 1700;
        deleting = true;
      } else if (deleting && charIdx === 0) {
        deleting = false;
        wordIdx = (wordIdx + 1) % TYPE_WORDS.length;
        delay = 380;
      }
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, 800);
    return () => clearTimeout(timer);
  }, [query, compact]);

  // ---- derived --------------------------------------------------------
  const companies = useMemo(
    () => Array.from(new Set(apps.map((a) => a.company))).sort(),
    [apps]
  );

  const catCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of apps) m[a.category] = (m[a.category] ?? 0) + 1;
    return m;
  }, [apps]);

  const preVerdict = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (category && a.category !== category) return false;
      if (company && a.company !== company) return false;
      if (q) {
        const hay =
          `${a.name} ${a.category} ${a.company} ${a.threat} ${a.tagline}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [apps, query, category, company]);

  const verdictCounts = useMemo(
    () => ({
      ALL: preVerdict.length,
      KILLED: preVerdict.filter((a) => a.verdict === 'KILLED').length,
      WOUNDED: preVerdict.filter((a) => a.verdict === 'WOUNDED').length,
      SURVIVED: preVerdict.filter((a) => a.verdict === 'SURVIVED').length,
    }),
    [preVerdict]
  );

  const filtered = useMemo(() => {
    const out = preVerdict.filter((a) => verdict === 'ALL' || a.verdict === verdict);
    return [...out].sort((a, b) => {
      switch (sort) {
        case 'price':
          return b.price - a.price;
        case 'date':
          return b.date.localeCompare(a.date);
        case 'name':
          return a.name.localeCompare(b.name);
        case 'votes':
          return b.votes - a.votes;
        case 'brutal':
        default:
          return brutality(b) - brutality(a) || b.votes - a.votes;
      }
    });
  }, [preVerdict, verdict, sort]);

  const spend = useMemo(
    () => filtered.filter((a) => a.verdict !== 'SURVIVED').reduce((s, a) => s + a.price, 0),
    [filtered]
  );

  const visible = filtered.slice(0, limit);
  const hasFilters =
    !!query || (!!category && !lockCategory) || verdict !== 'ALL' || (!!company && !lockCompany);

  function clearAll() {
    setQuery('');
    if (!lockCategory) setCategory(null);
    setVerdict('ALL');
    if (!lockCompany) setCompany(null);
  }

  function shareView() {
    if (typeof window === 'undefined') return;
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const shownCats = showAllCats ? categories : categories.slice(0, 14);

  return (
    <div className="flex w-full flex-col gap-6">
      {/* ---------------------------------------------------------- search */}
      <div className="relative mx-auto w-full max-w-2xl">
        <span className="material-symbols-outlined pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[19px] text-faint">
          search
        </span>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-xl border border-hair bg-card py-3.5 pl-12 pr-24 font-mono text-[15px]
            text-on-surface shadow-card outline-none transition-all placeholder:text-faint
            focus:border-primary/50 focus:shadow-glow"
          placeholder={placeholder}
          type="search"
          aria-label="Search tools"
        />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          {query ? (
            <button
              onClick={() => setQuery('')}
              className="material-symbols-outlined text-[18px] text-faint hover:text-on-surface"
              aria-label="Clear search"
            >
              close
            </button>
          ) : (
            <kbd className="hidden rounded border border-hair px-1.5 py-0.5 font-mono text-[10px] text-faint sm:block">
              /
            </kbd>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------ verdict tabs */}
      <div className="mx-auto flex w-full max-w-2xl gap-1.5 rounded-xl border border-hair bg-surface-container-low p-1.5">
        {(['ALL', 'KILLED', 'WOUNDED', 'SURVIVED'] as const).map((v) => {
          const on = verdict === v;
          const color =
            v === 'KILLED'
              ? 'var(--c-survived)'
              : v === 'WOUNDED'
                ? 'var(--c-wounded)'
                : v === 'SURVIVED'
                  ? 'var(--c-killed)'
                  : 'var(--c-on-surface)';
          return (
            <button
              key={v}
              onClick={() => setVerdict(v)}
              aria-pressed={on}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1.5 py-2 font-mono
                text-[10px] font-semibold uppercase tracking-wide transition-all sm:gap-1.5 sm:px-2 sm:text-[11px] ${
                  on ? 'bg-card shadow-card' : 'text-faint hover:text-on-surface'
                }`}
              style={on ? { color: `rgb(${color})` } : undefined}
            >
              {v !== 'ALL' && (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: `rgb(${color})` }}
                />
              )}
              <span className="truncate">{v === 'ALL' ? 'All' : VERDICT_META[v].label}</span>
              <span className="tnum hidden opacity-50 min-[420px]:inline">{verdictCounts[v]}</span>
            </button>
          );
        })}
      </div>

      <p className="-mt-2 text-center font-mono text-[10.5px] text-faint">
        Every verdict below carries the reason it was given.{' '}
        <a href="/methodology" className="text-on-surface-variant no-underline hover:text-on-surface">
          How we decide →
        </a>
      </p>

      {/* ------------------------------------------------------- filter rows */}
      {!compact && (
        <div className="flex flex-col gap-3">
          {!lockCompany && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="label mr-1">killed by</span>
              {companies.map((co) => (
                <button
                  key={co}
                  onClick={() => setCompany(company === co ? null : co)}
                  className={company === co ? 'chip chip-on' : 'chip'}
                >
                  {co}
                </button>
              ))}
            </div>
          )}

          {!lockCategory && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                onClick={() => setCategory(null)}
                className={category === null ? 'chip chip-on' : 'chip'}
              >
                All categories
              </button>
              {shownCats.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setCategory(category === c.name ? null : c.name)}
                  className={category === c.name ? 'chip chip-on' : 'chip'}
                >
                  <span
                    className="material-symbols-outlined text-[14px]"
                    style={{ color: category === c.name ? 'inherit' : c.color }}
                  >
                    {c.icon}
                  </span>
                  {c.name}
                  <span className="tnum opacity-40">{catCounts[c.name] ?? 0}</span>
                </button>
              ))}
              {categories.length > 14 && (
                <button onClick={() => setShowAllCats((s) => !s)} className="chip">
                  {showAllCats ? 'show fewer' : `+${categories.length - 14} more`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------- list header */}
      <div className="flex flex-col gap-3 border-t border-hair pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-[26px] leading-none">The Death List</h2>
          <span className="tnum font-mono text-xs text-faint">
            {filtered.length.toLocaleString()} of {apps.length.toLocaleString()}
          </span>
          {spend > 0 && (
            <span className="hidden font-mono text-xs text-faint sm:inline">
              · <span className="text-primary">${spend.toLocaleString()}/mo</span> at risk
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasFilters && (
            <button onClick={clearAll} className="chip">
              <span className="material-symbols-outlined text-[14px]">filter_alt_off</span>
              clear
            </button>
          )}
          <button onClick={shareView} className="chip" title="Copy a link to this filtered view">
            <span className="material-symbols-outlined text-[14px]">
              {copied ? 'check' : 'link'}
            </span>
            {copied ? 'copied' : 'share view'}
          </button>

          <div className="flex rounded-lg border border-hair p-0.5">
            {(['rows', 'cards'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                aria-label={`${v} view`}
                aria-pressed={view === v}
                className={`grid h-7 w-8 place-items-center rounded transition-colors ${
                  view === v ? 'bg-surface-container text-on-surface' : 'text-faint'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {v === 'rows' ? 'view_list' : 'grid_view'}
                </span>
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 rounded-lg border border-hair px-2.5 py-1.5">
            <span className="material-symbols-outlined text-[14px] text-faint">swap_vert</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="cursor-pointer bg-transparent font-mono text-[11px] font-medium text-on-surface outline-none"
              aria-label="Sort"
            >
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                <option key={k} value={k} className="bg-card text-on-surface">
                  {SORT_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* ------------------------------------------------------------- list */}
      <div
        ref={listRef}
        className={
          view === 'cards'
            ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'
            : 'flex flex-col gap-1.5'
        }
      >
        {visible.map((a, i) =>
          view === 'cards' ? (
            <Card
              key={a.slug}
              app={a}
              index={i}
              votes={voteCounts[a.slug] ?? a.votes}
              voted={voted.has(a.slug)}
              busy={voting === a.slug}
              onVote={handleVote}
              picked={picked.includes(a.slug)}
              onPick={togglePick}
            />
          ) : (
            <Row
              key={a.slug}
              app={a}
              index={i}
              votes={voteCounts[a.slug] ?? a.votes}
              voted={voted.has(a.slug)}
              busy={voting === a.slug}
              onVote={handleVote}
              picked={picked.includes(a.slug)}
              onPick={togglePick}
            />
          )
        )}

        {filtered.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-hair py-16 text-center">
            <div className="font-display text-4xl text-faint">no casualties</div>
            <p className="mt-2 font-mono text-[13px] text-on-surface-variant">
              Nothing matches {query ? <span className="text-on-surface">“{query}”</span> : 'those filters'}.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button onClick={clearAll} className="btn-ghost !py-2 !text-[13px]">
                Reset filters
              </button>
              <a href="/submit" className="btn-primary !py-2 !text-[13px]">
                Submit it as a casualty
              </a>
            </div>
          </div>
        )}
      </div>

      {limit < filtered.length && (
        <button
          onClick={() => setLimit((l) => l + PAGE)}
          className="btn-ghost mx-auto !px-6"
        >
          Show {Math.min(PAGE, filtered.length - limit)} more
          <span className="font-mono text-[11px] text-faint">
            ({filtered.length - limit} left)
          </span>
        </button>
      )}

      {/* --------------------------------------------------- compare tray */}
      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-full border border-hair bg-card/95 px-4 py-2.5 shadow-lift backdrop-blur-xl">
          <span className="font-mono text-[11px] text-faint">
            {picked.length} selected
          </span>
          <div className="hidden gap-1 sm:flex">
            {picked.map((s) => (
              <span key={s} className="rounded-full bg-surface-container px-2.5 py-1 font-mono text-[11px]">
                {apps.find((a) => a.slug === s)?.name ?? s}
              </span>
            ))}
          </div>
          <a
            href={`/compare?tools=${picked.join(',')}`}
            className="btn-primary !px-3.5 !py-1.5 !text-[12px]"
          >
            Compare
          </a>
          <button
            onClick={() => setPicked([])}
            aria-label="Clear selection"
            className="material-symbols-outlined text-[18px] text-faint hover:text-on-surface"
          >
            close
          </button>
        </div>
      )}

      {!compact && (
        <p className="text-center font-mono text-[11px] text-faint">
          <kbd className="rounded border border-hair px-1 py-0.5">/</kbd> search ·
          <kbd className="ml-1.5 rounded border border-hair px-1 py-0.5">j</kbd>
          <kbd className="ml-1 rounded border border-hair px-1 py-0.5">k</kbd> move ·
          <kbd className="ml-1.5 rounded border border-hair px-1 py-0.5">enter</kbd> open
        </p>
      )}
    </div>
  );
}

/* ================================================================== rows */

interface ItemProps {
  app: App;
  index: number;
  votes: number;
  voted: boolean;
  busy: boolean;
  onVote: (e: React.MouseEvent, slug: string) => void;
  picked: boolean;
  onPick: (e: React.MouseEvent, slug: string) => void;
}

function Logo({ app, size = 34 }: { app: App; size?: number }) {
  const url = logoUrl(app.domain);
  return (
    <div
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-hair text-[12px] font-semibold text-white/80"
      style={{ width: size, height: size, backgroundColor: app.logoBg }}
    >
      {app.initial}
      {url && (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full bg-card object-contain p-1.5"
          data-fallback={logoFallbackChain(app.domain) ?? undefined}
          onError={(e) => {
            const img = e.currentTarget;
            const chain = (img.dataset.fallback || '').split('|').filter(Boolean);
            const i = Number(img.dataset.fbi || '0');
            // walk the fallback providers in order, then show the letter chip
            if (i < chain.length) {
              img.dataset.fbi = String(i + 1);
              img.src = chain[i];
              return;
            }
            img.style.display = 'none';
          }}
        />
      )}
    </div>
  );
}

/**
 * Solid answer pill. Fixed min-width so the column reads as a straight edge
 * down the list instead of ragged pills of three different lengths.
 */
function VerdictTag({ v, small }: { v: Verdict; small?: boolean }) {
  const m = VERDICT_META[v];
  return (
    <span
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-md font-mono font-bold tracking-[0.06em] ${
        small ? 'min-w-[5.6rem] px-2 py-1 text-[9.5px]' : 'min-w-[6.4rem] px-2.5 py-1.5 text-[10.5px]'
      }`}
      style={{ backgroundColor: `rgb(${m.badgeVar})`, color: `rgb(${m.badgeInk})` }}
    >
      {m.label}
    </span>
  );
}

function VoteBtn({ votes, voted, busy, onClick }: { votes: number; voted: boolean; busy: boolean; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={voted || busy}
      title={voted ? 'Voted' : 'Vote'}
      aria-label={voted ? 'Already voted' : 'Vote'}
      className={`inline-flex w-[4.1rem] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] transition-all ${
        voted
          ? 'border-primary/50 bg-primary/10 text-primary'
          : 'border-hair text-faint hover:border-primary/50 hover:text-primary'
      }`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {voted ? 'arrow_upward' : 'expand_less'}
      </span>
      <span className="tnum">{votes.toLocaleString()}</span>
    </button>
  );
}

function PickBtn({ picked, onClick }: { picked: boolean; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={picked ? 'Remove from comparison' : 'Add to comparison'}
      aria-label={picked ? 'Remove from comparison' : 'Add to comparison'}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded border transition-colors ${
        picked
          ? 'border-primary bg-primary text-on-primary'
          : 'border-hair text-faint opacity-0 hover:border-primary hover:text-primary group-hover:opacity-100 focus:opacity-100'
      }`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {picked ? 'check' : 'add'}
      </span>
    </button>
  );
}

/** Entry-level paid plan, given its own column so the list is scannable by cost. */
function Price({ price }: { price: number }) {
  if (price === 0) {
    return (
      <span className="hidden shrink-0 text-right font-mono text-[11px] text-faint sm:block sm:w-[5.5rem]">
        free
      </span>
    );
  }
  return (
    <span className="hidden shrink-0 text-right sm:block sm:w-[5.5rem]">
      <span className="tnum font-display text-[15px] leading-none text-on-surface">
        ${price.toLocaleString()}
      </span>
      <span className="ml-0.5 font-mono text-[10px] text-faint">/mo</span>
    </span>
  );
}

function Row({ app, index, votes, voted, busy, onVote, picked, onPick }: ItemProps) {
  const why = verdictCase(app);
  return (
    <a
      data-row
      href={`/app/${app.slug}`}
      className="card-i group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 no-underline
        outline-none focus:border-primary/60 sm:grid-cols-[2rem_auto_minmax(0,1fr)_auto_auto] sm:gap-4 sm:px-4
        md:grid-cols-[2rem_auto_minmax(0,0.85fr)_minmax(0,1.35fr)_auto_auto]"
    >
      <span className="tnum hidden font-mono text-[11px] text-faint sm:block">
        {String(index + 1).padStart(3, '0')}
      </span>
      <Logo app={app} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium text-on-surface">{app.name}</span>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-[11px] text-faint">
          <span className="material-symbols-outlined text-[12px]" style={{ color: app.categoryColor }}>
            {app.categoryIcon}
          </span>
          <span className="truncate">{app.category}</span>
          <span className="sm:hidden">· {app.price === 0 ? 'free' : `$${app.price}`}</span>
        </div>
      </div>
      <div className="hidden min-w-0 md:block">
        {/* who shipped it, when, and what it was — the evidence line. Wrapped
            rather than truncated: the named launch is the specific half, and a
            column of identical-looking reasons is what a truncated one gives. */}
        <div className="clamp-2 font-mono text-[11px] text-faint">
          <span className="text-on-surface-variant">{app.company}</span> · {app.date.slice(0, 7)} ·{' '}
          {app.threat}
        </div>
        {/* the reason, not just the trigger — a bare badge is worth nothing.
            The consequence half stands alone; the mechanism is on the tool page. */}
        <div className="clamp-3 mt-0.5 text-[12.5px] leading-snug text-on-surface-variant">
          {why.consequence}
        </div>
      </div>
      <Price price={app.price} />
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <VerdictTag v={app.verdict} small />
        <span className="hidden sm:contents">
          <PickBtn picked={picked} onClick={(e) => onPick(e, app.slug)} />
        </span>
        <VoteBtn votes={votes} voted={voted} busy={busy} onClick={(e) => onVote(e, app.slug)} />
      </div>
      {/* below md there is no reason column, so it gets a full-width row of its
          own rather than being squeezed between the name and the badge */}
      <div className="col-span-3 text-[12px] leading-snug text-on-surface-variant sm:col-span-5 md:hidden">
        {why.consequence}
      </div>
    </a>
  );
}

function Card({ app, votes, voted, busy, onVote, picked, onPick }: ItemProps) {
  const why = verdictCase(app);
  return (
    <a
      data-row
      href={`/app/${app.slug}`}
      className="card-i group flex min-w-0 flex-col gap-3 p-4 no-underline outline-none focus:border-primary/60"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo app={app} size={38} />
          <div className="min-w-0">
            <div className="truncate font-medium text-on-surface">{app.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-faint">
              <span
                className="material-symbols-outlined text-[12px]"
                style={{ color: app.categoryColor }}
              >
                {app.categoryIcon}
              </span>
              <span className="truncate">{app.category}</span>
            </div>
          </div>
        </div>
        <PickBtn picked={picked} onClick={(e) => onPick(e, app.slug)} />
      </div>

      <p className="clamp-2 text-[13px] leading-relaxed text-on-surface-variant">{app.tagline}</p>

      <div className="mt-auto rounded-lg border border-hair bg-surface-container-low p-3">
        <div className="label !text-[9px]">why</div>
        <p className="clamp-4 mt-1 text-[12.5px] leading-snug text-on-surface-variant">
          {why.consequence}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-hair pt-3">
        <VerdictTag v={app.verdict} small />
        <div className="flex items-center gap-2">
          <span className="tnum font-mono text-[11px] text-faint">
            {app.price === 0 ? 'free' : `$${app.price}/mo`}
          </span>
          <VoteBtn votes={votes} voted={voted} busy={busy} onClick={(e) => onVote(e, app.slug)} />
        </div>
      </div>
    </a>
  );
}

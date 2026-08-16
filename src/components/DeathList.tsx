import { useEffect, useMemo, useRef, useState } from 'react';
import { logoUrl, type App, type Verdict } from '../data/apps';
import { castVote, votedSlugs } from '../lib/vote';

const VERDICT_STYLE: Record<Verdict, string> = {
  KILLED: 'bg-[#f44336] text-white',
  WOUNDED: 'bg-[#ffc107] text-black',
  SURVIVED: 'bg-primary text-on-primary',
};

type SortKey = 'votes' | 'price' | 'date' | 'name';

interface Props {
  apps: App[];
  categories: { name: string; icon: string; color: string }[];
}

const TYPE_WORDS = ['Jasper', 'Grammarly', 'Notion', 'Copilot', 'Perplexity'];

export default function DeathList({ apps, categories }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | 'ALL'>('ALL');
  const [company, setCompany] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('date');
  const [placeholder, setPlaceholder] = useState('Type an app…  (⌘K)');
  const inputRef = useRef<HTMLInputElement>(null);

  // inline voting (no navigation)
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [voting, setVoting] = useState<string | null>(null);

  useEffect(() => {
    setVoteCounts(Object.fromEntries(apps.map((a) => [a.slug, a.votes])));
  }, [apps]);
  useEffect(() => {
    setVoted(new Set(votedSlugs()));
  }, []);

  async function handleVote(e: React.MouseEvent, slug: string) {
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
  }

  // ⌘K / Ctrl+K to focus search
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // typewriter placeholder (pauses when the user has typed something)
  useEffect(() => {
    if (query) return;
    let wordIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const word = TYPE_WORDS[wordIdx];
      charIdx += deleting ? -1 : 1;
      setPlaceholder(`Type "${word.slice(0, charIdx)}"  (⌘K)`);
      let delay = deleting ? 45 : 95;
      if (!deleting && charIdx === word.length) {
        delay = 1600;
        deleting = true;
      } else if (deleting && charIdx === 0) {
        deleting = false;
        wordIdx = (wordIdx + 1) % TYPE_WORDS.length;
        delay = 400;
      }
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, 700);
    return () => clearTimeout(timer);
  }, [query]);

  const companies = useMemo(
    () => Array.from(new Set(apps.map((a) => a.company))),
    [apps]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = apps.filter((a) => {
      if (category && a.category !== category) return false;
      if (verdict !== 'ALL' && a.verdict !== verdict) return false;
      if (company && a.company !== company) return false;
      if (q) {
        const hay = `${a.name} ${a.category} ${a.company} ${a.threat} ${a.tagline}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    out = [...out].sort((a, b) => {
      switch (sort) {
        case 'price':
          return b.price - a.price;
        case 'date':
          return b.date.localeCompare(a.date);
        case 'name':
          return a.name.localeCompare(b.name);
        case 'votes':
        default:
          return b.votes - a.votes;
      }
    });
    return out;
  }, [apps, query, category, verdict, company, sort]);

  const filteredObsolete = useMemo(
    () =>
      filtered
        .filter((a) => a.verdict !== 'SURVIVED')
        .reduce((s, a) => s + a.price, 0),
    [filtered]
  );

  const verdictTabs: (Verdict | 'ALL')[] = ['ALL', 'KILLED', 'WOUNDED', 'SURVIVED'];

  return (
    <div className="w-full flex flex-col gap-8">
      {/* Terminal search */}
      <div className="relative w-full max-w-2xl mx-auto">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 font-code-sm text-code-sm text-primary font-bold">
          &gt;
        </div>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-card border border-hair/70 rounded-lg py-3 pl-10 pr-10 font-code-sm text-code-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition-all placeholder-on-surface-variant/40"
          placeholder={placeholder}
          type="text"
          aria-label="Search apps"
        />
        {query ? (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50 hover:text-on-surface material-symbols-outlined text-[18px]"
            aria-label="Clear search"
          >
            close
          </button>
        ) : (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 w-2 h-4 bg-primary cursor-blink" />
        )}
      </div>

      {/* Category pills */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 max-w-3xl mx-auto">
        <Pill active={category === null} onClick={() => setCategory(null)}>
          All
        </Pill>
        {categories.map((c) => (
          <Pill
            key={c.name}
            active={category === c.name}
            onClick={() => setCategory(category === c.name ? null : c.name)}
            icon={c.icon}
          >
            {c.name}
          </Pill>
        ))}
      </div>

      {/* Company chips */}
      <div className="flex flex-wrap items-center justify-center gap-2 -mt-4">
        <span className="font-code-sm text-[10px] uppercase tracking-widest text-on-surface-variant/50 mr-1">
          killed by:
        </span>
        {companies.map((co) => (
          <button
            key={co}
            onClick={() => setCompany(company === co ? null : co)}
            className={`px-3 py-1 rounded-full font-code-sm text-[11px] transition-all border ${
              company === co
                ? 'bg-on-surface text-background border-on-surface'
                : 'bg-transparent text-on-surface-variant border-hair/70 hover:border-on-surface/40'
            }`}
          >
            {co}
          </button>
        ))}
      </div>

      {/* List header controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-1 pt-2">
        <div>
          <h2 className="font-headline-sm text-2xl font-bold">The Death List</h2>
          <p className="font-code-sm text-xs text-on-surface-variant mt-1">
            {filtered.length} result{filtered.length === 1 ? '' : 's'} ·{' '}
            <span className="text-primary font-semibold">
              ${filteredObsolete.toLocaleString()}/mo
            </span>{' '}
            rendered obsolete
          </p>
        </div>
        <div className="font-code-sm text-xs text-on-surface-variant flex flex-wrap items-center gap-3">
          <div className="flex bg-surface-container rounded p-0.5">
            {verdictTabs.map((v) => (
              <button
                key={v}
                onClick={() => setVerdict(v)}
                className={`px-3 py-1 rounded text-[10px] font-bold transition-colors ${
                  verdict === v
                    ? 'bg-on-surface text-background'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5">
            <span className="opacity-60">sort:</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="bg-transparent font-code-sm text-xs font-semibold text-on-surface focus:outline-none cursor-pointer"
            >
              <option value="votes">votes</option>
              <option value="price">price</option>
              <option value="date">newest</option>
              <option value="name">name</option>
            </select>
          </label>
        </div>
      </div>

      {/* Table header */}
      <div className="hidden md:grid grid-cols-12 gap-4 py-2 px-4 font-code-sm text-[10px] text-on-surface-variant uppercase tracking-wider">
        <div className="col-span-1">#</div>
        <div className="col-span-4">App</div>
        <div className="col-span-3">What replaced it</div>
        <div className="col-span-1">Price</div>
        <div className="col-span-3 flex justify-between">
          <span>Verdict</span>
          <span>Vote</span>
        </div>
      </div>

      {/* Rows */}
      <div className="flex flex-col gap-2 w-full -mt-4">
        {filtered.map((a, i) => (
          <a
            key={a.slug}
            href={`/app/${a.slug}`}
            className="grid grid-cols-12 gap-3 md:gap-4 py-3 px-4 items-center text-sm bg-card border border-hair/70 hover:border-secondary hover:bg-secondary/[0.06] transition-colors no-underline text-on-surface"
          >
            <div className="hidden md:block col-span-1 font-code-sm text-xs text-on-surface-variant">
              {String(i + 1).padStart(2, '0')}
            </div>
            <div className="col-span-8 md:col-span-4 flex items-center gap-3">
              <div
                className="relative w-7 h-7 rounded flex items-center justify-center shrink-0 text-[11px] font-bold overflow-hidden"
                style={{ backgroundColor: a.logoBg }}
              >
                {a.initial}
                {logoUrl(a.domain) && (
                  <img
                    src={logoUrl(a.domain)!}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-contain p-1 bg-card"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-on-surface truncate">{a.name}</div>
                <div className="font-code-sm text-[10px] text-on-surface-variant truncate flex items-center gap-1">
                  <span
                    className="material-symbols-outlined text-[12px]"
                    style={{ color: a.categoryColor }}
                  >
                    {a.categoryIcon}
                  </span>
                  {a.category}
                  <span className="md:hidden">· ${a.price}/mo</span>
                </div>
              </div>
            </div>
            <div className="hidden md:block col-span-3 font-code-sm text-xs text-on-surface-variant leading-snug">
              <span className="text-on-surface font-semibold">{a.company}</span>
              <span className="opacity-50"> — </span>
              <span className="line-clamp-2">{a.threat}</span>
            </div>
            <div className="hidden md:block col-span-1 font-code-sm text-xs whitespace-nowrap">
              {a.price === 0 ? 'free' : `$${a.price}`}
            </div>
            <div className="col-span-4 md:col-span-3 flex justify-end md:justify-between items-center gap-2">
              <span
                className={`inline-flex items-center justify-center px-2 py-0.5 font-code-sm text-[10px] font-bold whitespace-nowrap ${VERDICT_STYLE[a.verdict]}`}
              >
                {a.verdict}
              </span>
              <button
                type="button"
                onClick={(e) => handleVote(e, a.slug)}
                disabled={voted.has(a.slug) || voting === a.slug}
                aria-label={`Vote for ${a.name}`}
                title={voted.has(a.slug) ? 'Voted' : 'Vote'}
                className={`inline-flex items-center gap-1 px-2 py-1 border font-code-sm text-xs transition-colors ${
                  voted.has(a.slug)
                    ? 'border-primary text-primary bg-primary/[0.08]'
                    : 'border-hair/70 text-on-surface-variant hover:border-primary hover:text-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  {voted.has(a.slug) ? 'arrow_upward' : 'expand_less'}
                </span>
                {(voteCounts[a.slug] ?? a.votes).toLocaleString()}
              </button>
            </div>
          </a>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-16 font-code-sm text-sm text-on-surface-variant">
            <div className="text-2xl mb-2">¯\_(ツ)_/¯</div>
            No casualties match{' '}
            <span className="text-on-surface font-semibold">"{query}"</span>.
            <div className="mt-3">
              <button
                onClick={() => {
                  setQuery('');
                  setCategory(null);
                  setVerdict('ALL');
                  setCompany(null);
                }}
                className="text-primary hover:underline"
              >
                clear filters
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Pill({
  children,
  active,
  onClick,
  icon,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  icon?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 font-ui-label-sm text-[11px] uppercase tracking-wider flex items-center gap-1.5 transition-colors border ${
        active
          ? 'bg-primary text-on-primary border-primary'
          : 'bg-card text-on-surface-variant border-hair/70 hover:bg-secondary hover:text-on-secondary hover:border-secondary'
      }`}
    >
      {icon && <span className="material-symbols-outlined text-[14px]">{icon}</span>}
      {children}
    </button>
  );
}

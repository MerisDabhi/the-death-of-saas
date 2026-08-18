import { useEffect, useState } from 'react';
import { castVote, hasVoted } from '../lib/vote';

export default function VoteButton({ slug, initial }: { slug: string; initial: number }) {
  const [count, setCount] = useState(initial);
  const [voted, setVoted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setVoted(hasVoted(slug)), [slug]);

  async function vote() {
    if (voted || busy) return;
    setBusy(true);
    setCount((c) => c + 1);
    setVoted(true);
    try {
      const n = await castVote(slug);
      if (n != null) setCount(n);
    } catch {
      setCount((c) => c - 1);
      setVoted(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={vote}
      disabled={voted || busy}
      aria-label={voted ? 'Already voted' : 'Vote for this verdict'}
      className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 font-mono text-[13px] transition-all ${
        voted
          ? 'border-primary/50 bg-primary/10 text-primary'
          : 'border-hair text-on-surface-variant hover:border-primary/50 hover:text-primary'
      }`}
    >
      <span className="material-symbols-outlined text-[18px]">
        {voted ? 'arrow_upward' : 'expand_less'}
      </span>
      <span className="tnum font-semibold">{count.toLocaleString()}</span>
      <span className="opacity-60">{voted ? 'voted' : 'votes'}</span>
    </button>
  );
}

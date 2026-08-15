import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const KEY = 'tdos_voted';
const VOTER_KEY = 'tdos_voter';

/** Stable per-browser id so the server can dedupe votes (not just localStorage). */
function voterId(): string {
  try {
    let id = localStorage.getItem(VOTER_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VOTER_KEY, id);
    }
    return id;
  } catch {
    return 'anon';
  }
}

function hasVoted(slug: string): boolean {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]').includes(slug);
  } catch {
    return false;
  }
}
function rememberVote(slug: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!list.includes(slug)) list.push(slug);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export default function VoteButton({ slug, initial }: { slug: string; initial: number }) {
  const [count, setCount] = useState(initial);
  const [voted, setVoted] = useState(false);
  const [busy, setBusy] = useState(false);

  // reflect any votes cast since build, and whether this browser already voted
  useEffect(() => {
    setVoted(hasVoted(slug));
    supabase
      .from('apps')
      .select('votes')
      .eq('slug', slug)
      .single()
      .then(({ data }) => {
        if (data && typeof data.votes === 'number') setCount(data.votes);
      });
  }, [slug]);

  async function vote() {
    if (voted || busy) return;
    setBusy(true);
    setCount((c) => c + 1); // optimistic
    const { data, error } = await supabase.rpc('vote_app', {
      app_slug: slug,
      p_voter: voterId(),
    });
    if (error) {
      setCount((c) => c - 1); // rollback
      setBusy(false);
      return;
    }
    if (typeof data === 'number') setCount(data);
    rememberVote(slug);
    setVoted(true);
    setBusy(false);
  }

  return (
    <button
      onClick={vote}
      disabled={voted || busy}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-code-sm text-sm font-semibold transition-all border ${
        voted
          ? 'bg-primary text-on-primary border-primary'
          : 'bg-card text-on-surface border-hair/70 hover:border-primary/50'
      } ${busy ? 'opacity-70' : ''}`}
      aria-pressed={voted}
    >
      <span className="material-symbols-outlined text-[18px]">
        {voted ? 'arrow_upward' : 'expand_less'}
      </span>
      {count.toLocaleString()}
      <span className="opacity-60 text-xs">{voted ? 'voted' : 'vote'}</span>
    </button>
  );
}

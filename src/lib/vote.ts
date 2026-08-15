import { supabase } from './supabase';

const VOTED_KEY = 'tdos_voted';
const VOTER_KEY = 'tdos_voter';

/** Stable per-browser id so the server can dedupe votes. */
export function getVoterId(): string {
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

export function hasVoted(slug: string): boolean {
  try {
    return JSON.parse(localStorage.getItem(VOTED_KEY) || '[]').includes(slug);
  } catch {
    return false;
  }
}

export function votedSlugs(): string[] {
  try {
    return JSON.parse(localStorage.getItem(VOTED_KEY) || '[]');
  } catch {
    return [];
  }
}

function rememberVote(slug: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(VOTED_KEY) || '[]');
    if (!list.includes(slug)) list.push(slug);
    localStorage.setItem(VOTED_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Cast a vote for a tool. Returns the new server count (or null on failure). */
export async function castVote(slug: string): Promise<number | null> {
  const { data, error } = await supabase.rpc('vote_app', {
    app_slug: slug,
    p_voter: getVoterId(),
  });
  if (error) throw error;
  rememberVote(slug);
  return typeof data === 'number' ? data : null;
}

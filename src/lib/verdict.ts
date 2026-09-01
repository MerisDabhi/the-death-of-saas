// ---------------------------------------------------------------------------
// The reasoning behind a verdict.
//
// The site's whole premise is "trust this instead of the marketing copy", so a
// bare YES / KINDA / NOT REALLY badge is worth nothing on its own. Every verdict
// therefore carries a one-line reason and a four-row scorecard, both built from
// the fields recorded for that specific tool — the named launch, its date, the
// replacements we list, and the price.
//
// Two rules govern this file:
//
//  1. Never invent a fact. Every clause below is assembled from `app`; nothing
//     is asserted that the row does not already claim. If a field is missing,
//     the sentence gets shorter, not vaguer.
//  2. Say where the sentence came from. `source` is 'editorial' when a human
//     wrote `app.reason` and 'derived' when this module composed it, and the UI
//     prints that distinction. /methodology explains it in full.
//
// Grammar note: `threat` is a mix of noun phrases ("Assistants API + native
// RAG") and full clauses ("Models can read a stack trace but cannot record the
// user session"). Nothing here embeds it as the object of a verb — it always
// stands as its own sentence — so both shapes read correctly.
// ---------------------------------------------------------------------------
import type { Alternative, App, Verdict } from '../data/apps';

export type CheckState = 'pass' | 'partial' | 'fail' | 'unknown';

export interface VerdictCheck {
  key: 'replacement' | 'coverage' | 'free-path' | 'stake';
  label: string;
  state: CheckState;
  /** the chip beside the label — says what the state means for THIS row */
  word: string;
  detail: string;
  /** true for the row that is a judgement call rather than a recorded fact */
  editorial?: boolean;
}

export interface VerdictCase {
  verdict: Verdict;
  /** the badge word: YES / KINDA / NOT REALLY */
  answer: string;
  /** what to actually do about it, in three words or so */
  action: string;
  /** one sentence, specific to this tool: mechanism + consequence */
  reason: string;
  /**
   * The mechanism half on its own ("Free GPT-4o content generation."), or null
   * when a human wrote the reason. Pages that already show `threat` elsewhere
   * render `consequence` alone so the sentence is not said twice.
   */
  mechanism: string | null;
  /** The consequence half: what the launch means for this subscription. */
  consequence: string;
  /** 'editorial' = a human wrote it; 'derived' = composed from the fields below */
  source: 'editorial' | 'derived';
  checks: VerdictCheck[];
  freeAlternatives: Alternative[];
  /** what we can actually back the verdict with */
  evidence: { source: boolean; freePath: boolean; alternatives: boolean };
  evidenceScore: number;
  monthYear: string;
  longDate: string;
  yearly: number;
}

/* ------------------------------------------------------------------ helpers */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2025-02-02" → "Feb 2025". Parsed by hand so it does not shift on timezone. */
export function monthYear(iso: string): string {
  const [y, m] = iso.split('-');
  const i = Number(m) - 1;
  return MONTHS[i] ? `${MONTHS[i]} ${y}` : y;
}

/** "2025-02-02" → "February 2, 2025" */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** ["A","B","C"] → "A, B and C" */
function join(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Trailing punctuation off, so the fragment can be closed with a full stop. */
function sentence(fragment: string): string {
  const s = fragment.trim().replace(/[.;,\s]+$/, '');
  if (!s) return '';
  return `${s[0].toUpperCase()}${s.slice(1)}.`;
}

function money(n: number): string {
  return `$${n.toLocaleString()}`;
}

/**
 * Category names read as prose without shouting, but acronyms have to survive:
 * "Dev Tools" → "dev tools", "Data & BI" → "data & BI", "CRM" → "CRM".
 */
function lowerLabel(label: string): string {
  return label
    .split(' ')
    .map((w) => (w === w.toUpperCase() ? w : w.toLowerCase()))
    .join(' ');
}

/** Verb agreement for a list of replacement names. */
function agree(names: string[], singular: string, plural: string): string {
  return names.length > 1 ? plural : singular;
}

/* --------------------------------------------------------------- the reason */

/**
 * The consequence half of the reason: what the launch means for this
 * subscription. Kept separate from the mechanism so the app page — which
 * already prints `threat` in the scorecard — does not say it twice.
 *
 * It has to stand alone, because dense views (list rows) show this half by
 * itself: no leading "That" or "It" with nothing to refer back to.
 */
function deriveConsequence(app: App, free: Alternative[], paid: Alternative[]): string {
  const freeNames = free.slice(0, 2).map((a) => a.name);
  const paidNames = paid.slice(0, 2).map((a) => a.name);
  const freeList = join(freeNames);
  const paidList = join(paidNames);
  const priced = app.price > 0;
  const per = `${money(app.price)}/mo`;

  if (app.verdict === 'KILLED') {
    if (freeNames.length) {
      const v = agree(freeNames, 'covers', 'cover');
      return priced
        ? `${freeList} now ${v} the same core job on a free tier, so the ${per} is optional.`
        : `${freeList} now ${v} the same core job, so there is little reason to run a second tool for it.`;
    }
    if (paidNames.length) {
      const v = agree(paidNames, 'picks', 'pick');
      return priced
        ? `${paidList} ${v} up the same job, so the ${per} now buys packaging rather than capability.`
        : `${paidList} ${v} up the same job, so this is no longer the only way to do it.`;
    }
    return priced
      ? `The job this charges ${per} for is a default capability now, not a product.`
      : `The job this exists to do is a default capability now, not a product.`;
  }

  if (app.verdict === 'WOUNDED') {
    if (freeNames.length) {
      const v = agree(freeNames, 'covers', 'cover');
      return priced
        ? `${freeList} ${v} the headline feature free, so the ${per} is now paying for the workflow around it.`
        : `${freeList} ${v} the headline feature free, and the workflow around it is why you would still open this.`;
    }
    return priced
      ? `${app.company}'s version covers the headline feature only, so the ${per} is now paying for the workflow around it, not the AI.`
      : `${app.company}'s version covers the headline feature only — the workflow around it is what still does the work.`;
  }

  // SURVIVED
  const job = lowerLabel(app.category);
  return priced
    ? `${app.company}'s version overlaps, but does not finish the ${job} job, so this one still earns its ${per}.`
    : `${app.company}'s version overlaps, but does not finish the ${job} job, so this one is still worth keeping open.`;
}

/** Three words on what to do about it — the reason a reader came here. */
function deriveAction(app: App, free: Alternative[]): string {
  if (app.verdict === 'KILLED') {
    if (free.length) return `Cancel it — switch to ${free[0].name}`;
    return app.price > 0 ? 'Cancel it and reprice the job' : 'Drop it from the stack';
  }
  if (app.verdict === 'WOUNDED') {
    return app.price > 0
      ? 'Downgrade — pay for the workflow, not the AI'
      : 'Keep it for the workflow, not the AI';
  }
  return app.price > 0
    ? `Keep paying — ${app.company} has not replaced it`
    : `Keep it — ${app.company} has not replaced it`;
}

/* ---------------------------------------------------------------- the checks */

const COVERAGE: Record<Verdict, { state: CheckState; word: string; detail: string }> = {
  KILLED: {
    state: 'pass',
    word: 'all of it',
    detail: 'The whole core job — the thing the subscription was actually for.',
  },
  WOUNDED: {
    state: 'partial',
    word: 'headline only',
    detail: 'The headline feature, but not the workflow, data or integrations around it.',
  },
  SURVIVED: {
    state: 'fail',
    word: 'not the job',
    detail: 'Parts of it. The job still needs the tool to get finished.',
  },
};

function deriveChecks(app: App, free: Alternative[]): VerdictCheck[] {
  const alts = app.alternatives ?? [];

  return [
    {
      key: 'replacement',
      label: 'A named launch, not a vibe',
      state: !app.threat ? 'unknown' : app.sourceUrl ? 'pass' : 'partial',
      word: app.threat ? (app.sourceUrl ? 'named + linked' : 'named, unlinked') : 'not named',
      detail: `${sentence(app.threat ?? '')} ${app.company}, ${longDate(app.date)} — ${
        app.sourceUrl ? 'announcement linked below.' : 'no announcement link recorded yet.'
      }`.trim(),
    },
    {
      key: 'coverage',
      label: 'How much of the job it covers',
      editorial: true,
      ...COVERAGE[app.verdict],
    },
    {
      key: 'free-path',
      label: 'Is there a free way to do it?',
      state: free.length ? 'pass' : alts.length ? 'partial' : 'unknown',
      word: free.length ? 'yes' : alts.length ? 'paid only' : 'none listed',
      detail: free.length
        ? `${free.length} of ${alts.length} listed replacements have a usable free tier: ${join(
            free.map((a) => a.name)
          )}.`
        : alts.length
          ? `${alts.length} replacement${alts.length === 1 ? '' : 's'} listed, all paid.`
          : 'No replacement recorded yet — this entry needs one.',
    },
    {
      key: 'stake',
      label: 'What the call is worth',
      state: app.price > 0 ? 'pass' : 'unknown',
      word: app.price > 0 ? `${money(app.price * 12)}/yr` : 'nothing to cancel',
      detail:
        app.price > 0
          ? `${money(app.price)}/mo at the entry paid tier — ${money(app.price * 12)} a year per seat.`
          : 'No paid entry tier tracked, so there is no subscription to cancel.',
    },
  ];
}

/* ------------------------------------------------------------------- public */

/** Everything the UI needs to show *why* this tool carries the verdict it does. */
export function verdictCase(app: App): VerdictCase {
  const alts = app.alternatives ?? [];
  const free = alts.filter((a) => a.free);
  const paid = alts.filter((a) => !a.free);
  const authored = app.reason?.trim();
  // An empty `threat` would leave a stray space at the head of `reason`; a row
  // without one still gets a usable consequence.
  const mechanism = authored ? null : sentence(app.threat ?? '') || null;
  const consequence = authored || deriveConsequence(app, free, paid);

  return {
    verdict: app.verdict,
    answer: app.verdict === 'KILLED' ? 'YES' : app.verdict === 'WOUNDED' ? 'KINDA' : 'NOT REALLY',
    action: deriveAction(app, free),
    reason: mechanism ? `${mechanism} ${consequence}` : consequence,
    mechanism,
    consequence,
    source: authored ? 'editorial' : 'derived',
    checks: deriveChecks(app, free),
    freeAlternatives: free,
    evidence: {
      source: Boolean(app.sourceUrl),
      freePath: free.length > 0,
      alternatives: alts.length >= 2,
    },
    evidenceScore:
      (app.sourceUrl ? 1 : 0) + (free.length ? 1 : 0) + (alts.length >= 2 ? 1 : 0),
    monthYear: monthYear(app.date),
    longDate: longDate(app.date),
    yearly: app.price * 12,
  };
}

/** Just the sentence — for list rows, cards and comparison tables. */
export function verdictReason(app: App): string {
  return verdictCase(app).reason;
}

/** The published rule each verdict is assigned by. Rendered on /methodology. */
export const VERDICT_RULE: Record<Verdict, { answer: string; rule: string; action: string }> = {
  KILLED: {
    answer: 'YES',
    rule: 'A named, shipped AI feature does the core job this tool was paid for, and there is a free or already-bundled way to get that job done.',
    action: 'Cancel it, and use the replacement listed on the entry.',
  },
  WOUNDED: {
    answer: 'KINDA',
    rule: 'The headline feature is now bundled elsewhere, but the workflow, data, integrations or compliance around it are still doing real work.',
    action: 'Downgrade or re-scope it. Stop paying for the AI part; keep it if you use the rest.',
  },
  SURVIVED: {
    answer: 'NOT REALLY',
    rule: 'A model overlaps with the tool but does not finish the job. The moat — workflow, proprietary data, taste or trust — held.',
    action: 'Keep paying. Re-check when the named company ships in this category again.',
  },
};

// ---------------------------------------------------------------------------
// The Death of SaaS — data model + seed dataset
// The live site reads from Supabase (see src/lib/db.ts). This module is the
// canonical type definition and the offline fallback dataset.
// ---------------------------------------------------------------------------

export type Verdict = 'KILLED' | 'WOUNDED' | 'SURVIVED';

export type Company =
  | 'OpenAI'
  | 'Anthropic'
  | 'xAI'
  | 'Google'
  | 'Meta'
  | 'Microsoft';

export const COMPANIES: Company[] = [
  'OpenAI',
  'Anthropic',
  'Google',
  'xAI',
  'Microsoft',
  'Meta',
];

export const COMPANY_META: Record<
  Company,
  { slug: string; color: string; blurb: string }
> = {
  OpenAI: {
    slug: 'openai',
    color: '#10a37f',
    blurb:
      'The most prolific killer on this list. Every ChatGPT surface launch — custom GPTs, Code Interpreter, Vision, Canvas, Search, Agent mode — absorbed a category that used to be somebody\u2019s whole company.',
  },
  Anthropic: {
    slug: 'anthropic',
    color: '#d97757',
    blurb:
      'Claude came for the long-document, long-context and coding tools. Projects, Artifacts, MCP and Claude Code each turned a paid workflow into a default capability.',
  },
  Google: {
    slug: 'google',
    color: '#4285f4',
    blurb:
      'Google kills by bundling. Gemini inside Docs, Sheets, Slides, Gmail, Meet, Photos and Search removes the reason to install a third-party add-on that charged for exactly that.',
  },
  xAI: {
    slug: 'xai',
    color: '#8b8b8b',
    blurb:
      'Grok\u2019s pitch is real-time social context and cheap generation, which puts pressure on social listening, meme/media tooling and anything priced on API markup.',
  },
  Microsoft: {
    slug: 'microsoft',
    color: '#0078d4',
    blurb:
      'Copilot everywhere: Windows, Office, Teams, GitHub, Edge, Power Platform. Microsoft rarely builds the best version — it builds the one already inside your company\u2019s licence.',
  },
  Meta: {
    slug: 'meta',
    color: '#0866ff',
    blurb:
      'Meta\u2019s move is to make the capability free and open. Llama, Meta AI in the apps, and AI ad creative tools undercut anything whose margin depended on model access.',
  },
};

export interface Alternative {
  name: string;
  url: string;
  note: string;
  free?: boolean;
}

export interface App {
  slug: string;
  name: string;
  /** short letter/logo shown in the list rows */
  initial: string;
  /** background color for the logo chip */
  logoBg: string;
  category: string;
  /** material-symbols glyph name for the category */
  categoryIcon: string;
  /** hex color for the category icon */
  categoryColor: string;
  /** the AI company whose feature threatened this tool */
  company: Company;
  /** monthly price in USD (entry paid tier) */
  price: number;
  verdict: Verdict;
  /** the specific AI feature / launch that did the damage */
  threat: string;
  /** ISO date of the launch that threatened it */
  date: string;
  votes: number;
  /** one-line summary shown on cards */
  tagline: string;
  /** longer editorial backstory for the detail page */
  backstory: string;
  alternatives: Alternative[];
  /** primary domain, used for the real logo + "visit site" link */
  domain?: string | null;
  /** link to the launch/announcement that backs the verdict */
  sourceUrl?: string | null;
  /**
   * Hand-written one-line reason for the verdict. Optional: when it is absent
   * `verdictCase()` composes a sentence from the fields above instead, and the
   * UI labels which of the two the reader is looking at. See src/lib/verdict.ts.
   */
  reason?: string | null;
}

/** Reduce a stored domain to a bare hostname the icon services can resolve. */
export function logoHost(domain?: string | null): string | null {
  if (!domain) return null;
  const host = domain
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .toLowerCase();
  return host || null;
}

/**
 * Primary favicon source. Paths are stripped first — `icons.duckduckgo.com`
 * 404s on anything that isn't a bare host (e.g. `adobe.com/products/premiere`).
 */
export function logoUrl(domain?: string | null): string | null {
  const host = logoHost(domain);
  if (!host) return null;
  return `https://icons.duckduckgo.com/ip3/${host}.ico`;
}

/** Second source, tried in the browser when the primary 404s. */
export function logoFallbackUrl(domain?: string | null): string | null {
  const host = logoHost(domain);
  if (!host) return null;
  return `https://www.google.com/s2/favicons?sz=128&domain=${host}`;
}

/**
 * Ordered favicon sources: DuckDuckGo → Google → icon.horse.
 * DuckDuckGo and Google both 404 for a meaningful tail of real tools
 * (TickTick, Heap, Tome, Phind, …); icon.horse resolves that tail, so with
 * all three chained every tracked tool ends up with a real logo instead of
 * the bare letter chip.
 */
export function logoSources(domain?: string | null): string[] {
  const host = logoHost(domain);
  if (!host) return [];
  return [
    `https://icons.duckduckgo.com/ip3/${host}.ico`,
    `https://www.google.com/s2/favicons?sz=128&domain=${host}`,
    `https://icon.horse/icon/${host}`,
  ];
}

/**
 * The fallback chain (everything after the primary `logoUrl`) as a single
 * pipe-delimited string for the `data-fallback` attribute. `window.__logoFallback`
 * walks it in order before giving up and showing the letter chip.
 */
export function logoFallbackChain(domain?: string | null): string | null {
  const rest = logoSources(domain).slice(1);
  return rest.length ? rest.join('|') : null;
}

export const VERDICT_META: Record<
  Verdict,
  {
    label: string;
    /** solid badge */
    bg: string;
    text: string;
    /** tinted badge used in dense lists */
    soft: string;
    dot: string;
    /** css var reference so inline styles can theme-flip */
    cssVar: string;
    /** solid answer-badge fill + ink */
    badgeVar: string;
    badgeInk: string;
    blurb: string;
  }
> = {
  // The site asks "Can AI replace ___?" — the verdict answers that question,
  // so the badge reads YES / KINDA / NOT REALLY. Colour follows the answer:
  // green = yes (stop paying), amber = partly, red = no (keep paying).
  KILLED: {
    label: 'YES',
    bg: 'bg-survived',
    text: 'text-black',
    soft: 'bg-survived/12 text-survived border border-survived/30',
    dot: '#33E667',
    cssVar: 'var(--c-survived)',
    badgeVar: 'var(--c-badge-yes)',
    badgeInk: 'var(--c-badge-yes-ink)',
    blurb:
      'A native AI feature replaced the core job this tool was paid for. Hard to justify the subscription today.',
  },
  WOUNDED: {
    label: 'KINDA',
    bg: 'bg-wounded',
    text: 'text-black',
    soft: 'bg-wounded/12 text-wounded border border-wounded/30',
    dot: '#FFB000',
    cssVar: 'var(--c-wounded)',
    badgeVar: 'var(--c-badge-kinda)',
    badgeInk: 'var(--c-badge-kinda-ink)',
    blurb:
      'The headline capability is now bundled elsewhere, but the product still holds real value in the margins.',
  },
  SURVIVED: {
    label: 'NOT REALLY',
    bg: 'bg-killed',
    text: 'text-white',
    soft: 'bg-killed/12 text-killed border border-killed/30',
    dot: '#FF4444',
    cssVar: 'var(--c-killed)',
    badgeVar: 'var(--c-badge-no)',
    badgeInk: 'var(--c-badge-no-ink)',
    blurb:
      'The AI came for it and missed. The moat — workflow, data, taste, or trust — held.',
  },
};

export const CATEGORIES = [
  { name: 'Writing', icon: 'edit_document', color: '#5b8def' },
  { name: 'AI Assistants', icon: 'robot_2', color: '#c084fc' },
  { name: 'Dev Tools', icon: 'code', color: '#38bdf8' },
  { name: 'Marketing', icon: 'campaign', color: '#f472b6' },
  { name: 'CRM', icon: 'contacts', color: '#818cf8' },
  { name: 'Scheduling', icon: 'calendar_month', color: '#2dd4bf' },
  { name: 'Design', icon: 'palette', color: '#a78bfa' },
  { name: 'Video', icon: 'videocam', color: '#fb7185' },
  { name: 'Voice & Audio', icon: 'graphic_eq', color: '#fb923c' },
  { name: 'Data & BI', icon: 'monitoring', color: '#94a3b8' },
  { name: 'Support', icon: 'support_agent', color: '#34d399' },
  { name: 'Search', icon: 'search', color: '#d6b06a' },
  { name: 'Productivity', icon: 'checklist', color: '#4ade80' },
  { name: 'Legal', icon: 'gavel', color: '#a3a3a3' },
  { name: 'Automation', icon: 'account_tree', color: '#f97316' },
  { name: 'Social Media', icon: 'share', color: '#60a5fa' },
  { name: 'SEO', icon: 'trending_up', color: '#4ade80' },
  { name: 'Email', icon: 'mail', color: '#f9a8d4' },
  { name: 'Finance', icon: 'payments', color: '#2dd4bf' },
  { name: 'Forms', icon: 'ballot', color: '#c4b5a0' },
  { name: 'Education', icon: 'school', color: '#93c5fd' },
  { name: 'Stock Media', icon: 'photo_library', color: '#e879f9' },
  { name: 'Website Builders', icon: 'language', color: '#38bdf8' },
  { name: 'Project Mgmt', icon: 'view_kanban', color: '#a1a1aa' },
  { name: 'HR & Recruiting', icon: 'badge', color: '#fbbf24' },
  { name: 'Analytics', icon: 'insights', color: '#7dd3fc' },
  { name: 'Security', icon: 'shield', color: '#f87171' },
  { name: 'Sales', icon: 'trending_up', color: '#facc15' },
  { name: 'Translation', icon: 'translate', color: '#5eead4' },
  { name: 'Health', icon: 'health_and_safety', color: '#86efac' },
  { name: 'Real Estate', icon: 'home_work', color: '#d8b4fe' },
  { name: 'E-commerce', icon: 'shopping_bag', color: '#fdba74' },
  { name: 'Notes & Knowledge', icon: 'menu_book', color: '#bef264' },
  { name: 'Music', icon: 'music_note', color: '#f0abfc' },
  { name: 'Gaming', icon: 'sports_esports', color: '#a5b4fc' },
  { name: 'Research', icon: 'science', color: '#67e8f9' },
] as const;

const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.name, c])) as Record<
  string,
  { name: string; icon: string; color: string }
>;

/** URL-safe slug for any label. */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function categoryMeta(name: string) {
  return CAT[name] ?? { name, icon: 'apps', color: '#94a3b8' };
}

function make(
  partial: Omit<App, 'initial' | 'logoBg' | 'categoryIcon' | 'categoryColor'> & {
    logoBg: string;
  }
): App {
  const cat = CAT[partial.category] ?? { icon: 'apps', color: '#94a3b8' };
  return {
    ...partial,
    initial: partial.name[0].toUpperCase(),
    categoryIcon: cat.icon,
    categoryColor: cat.color,
  };
}

export { make };

export const APPS: App[] = [
  make({
    slug: 'jasper',
    name: 'Jasper',
    logoBg: '#fff3e0',
    category: 'Writing',
    company: 'OpenAI',
    price: 49,
    verdict: 'KILLED',
    threat: 'ChatGPT + custom GPTs made templated marketing copy free',
    date: '2023-11-06',
    votes: 1240,
    tagline: 'AI copywriting priced like a SaaS in a world where the model is the product.',
    backstory:
      'Jasper raised at a $1.5B valuation selling a friendly wrapper around GPT-3 for marketing copy. When ChatGPT shipped for free — and then custom GPTs let anyone build a brand-voice writer in minutes — the core value proposition (prompt templates + a nice UI) evaporated. Jasper pivoted hard toward enterprise "brand voice" and workflow orchestration, but the $49/mo starting price is a tough sell when the underlying capability is a free chat box.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'The thing that ate its lunch. Free tier covers most copy tasks.', free: true },
      { name: 'Claude', url: 'https://claude.ai', note: 'Stronger long-form and brand-voice consistency.', free: true },
      { name: 'AI Writing prompts (self-hosted)', url: 'https://github.com/f/awesome-chatgpt-prompts', note: 'Community prompt libraries replace the template gallery.', free: true },
    ],
  }),
  make({
    slug: 'grammarly',
    name: 'Grammarly',
    logoBg: '#e3f2fd',
    category: 'Writing',
    company: 'OpenAI',
    price: 12,
    verdict: 'WOUNDED',
    threat: 'GPT-4 rewriting + native OS writing tools',
    date: '2024-06-10',
    votes: 985,
    tagline: 'Still great at inline grammar, but "rewrite this" is now a system feature.',
    backstory:
      'Grammarly built a genuinely useful real-time grammar layer across the OS. But its premium tier leaned on tone rewriting and paraphrasing — exactly what GPT-4 does better, and what Apple Intelligence and Windows now bake into the text field itself. Grammarly is wounded, not dead: the low-friction inline correction and the enterprise style-guide enforcement still hold value. The $12/mo upsell for "AI rewrite" is the part under pressure.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Paste-and-rewrite covers the premium tier.', free: true },
      { name: 'Apple Intelligence', url: 'https://www.apple.com/apple-intelligence/', note: 'System-level proofread & rewrite, free on device.', free: true },
      { name: 'LanguageTool', url: 'https://languagetool.org', note: 'Open-source grammar checker with a free tier.', free: true },
    ],
  }),
  make({
    slug: 'notion-ai',
    name: 'Notion AI',
    logoBg: '#e8f5e9',
    category: 'Productivity',
    company: 'Anthropic',
    price: 10,
    verdict: 'SURVIVED',
    threat: 'Claude Projects + long-context document Q&A',
    date: '2024-08-20',
    votes: 2410,
    tagline: 'The workspace is the moat; the AI add-on is a commodity.',
    backstory:
      'Notion AI is a $10/seat upsell that summarizes and drafts inside your docs. Claude Projects and long-context chat can do the raw reasoning, but Notion survives because the value is the structured workspace your team already lives in, not the model behind the "AI" button. The verdict: survived — the AI layer is undifferentiated, but the product it sits on is sticky.',
    alternatives: [
      { name: 'Claude Projects', url: 'https://claude.ai', note: 'Upload docs, ask questions, without the per-seat AI tax.', free: true },
      { name: 'Obsidian + Copilot plugin', url: 'https://obsidian.md', note: 'Local notes with your own API key.', free: true },
    ],
  }),
  make({
    slug: 'synthesia',
    name: 'Synthesia',
    logoBg: '#fce4ec',
    category: 'Video',
    company: 'OpenAI',
    price: 22,
    verdict: 'WOUNDED',
    threat: 'Sora + native avatar/video generation',
    date: '2024-12-09',
    votes: 802,
    tagline: 'Avatar videos are getting commoditized by general video models.',
    backstory:
      'Synthesia turns scripts into talking-head avatar videos — a category it basically invented for corporate training. Sora and the wave of general text-to-video models threaten the "just type a script" workflow, though Synthesia\'s enterprise avatars, brand controls, and 140+ languages keep it alive for now. Wounded: the novelty is gone, but the compliance-friendly enterprise packaging is real.',
    alternatives: [
      { name: 'Sora', url: 'https://openai.com/sora', note: 'General video gen; less avatar-specific but improving fast.' },
      { name: 'HeyGen', url: 'https://www.heygen.com', note: 'Direct competitor, similar pressure.' },
    ],
  }),
  make({
    slug: 'copy-ai',
    name: 'Copy.ai',
    logoBg: '#ede7f6',
    category: 'Writing',
    company: 'OpenAI',
    price: 36,
    verdict: 'KILLED',
    threat: 'Free ChatGPT + GPT-4o marketing copy',
    date: '2023-11-06',
    votes: 640,
    tagline: 'A prompt-template wrapper in a world of free prompt templates.',
    backstory:
      'Copy.ai sold the same thing as Jasper — GPT wrapped in copywriting templates — and faced the same reckoning. It has since repositioned as a "GTM AI" workflow platform for sales and marketing ops, effectively abandoning the individual copywriter market that a free chat box now owns.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Replaces the template gallery outright.', free: true },
      { name: 'Claude', url: 'https://claude.ai', note: 'Better long-form marketing narratives.', free: true },
    ],
  }),
  make({
    slug: 'chatpdf',
    name: 'ChatPDF',
    logoBg: '#ffebee',
    category: 'Productivity',
    company: 'Anthropic',
    price: 5,
    verdict: 'KILLED',
    threat: 'Claude & ChatGPT native PDF upload',
    date: '2023-10-30',
    votes: 1120,
    tagline: '"Chat with your PDF" became a checkbox in every major chatbot.',
    backstory:
      'ChatPDF was a clean single-purpose tool: upload a document, ask questions. Then Claude and ChatGPT both shipped native file upload with far larger context windows — for free or bundled into a plan you already pay for. There is little reason left to pay a separate $5/mo for a feature that is now table stakes everywhere.',
    alternatives: [
      { name: 'Claude', url: 'https://claude.ai', note: 'Upload PDFs directly, 200K-token context.', free: true },
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Native file analysis in the free tier.', free: true },
    ],
  }),
  make({
    slug: 'tome',
    name: 'Tome',
    logoBg: '#e0f7fa',
    category: 'Design',
    company: 'OpenAI',
    price: 20,
    verdict: 'KILLED',
    threat: 'GPT-4 + generic deck generation',
    date: '2024-02-15',
    votes: 430,
    tagline: 'The "AI presentations" bet folded before the category matured.',
    backstory:
      'Tome pitched AI-generated narrative presentations. As foundation models made "generate me a deck" a commodity and dedicated competitors piled in, Tome pivoted away from consumer decks toward sales enablement — and later wound down its original product. A cautionary tale of building a thin layer on a fast-moving model.',
    alternatives: [
      { name: 'Gamma', url: 'https://gamma.app', note: 'AI deck builder with a usable free tier.', free: true },
      { name: 'Claude + Slides export', url: 'https://claude.ai', note: 'Draft structure, then export to your tool of choice.', free: true },
    ],
  }),
  make({
    slug: 'github-copilot',
    name: 'GitHub Copilot',
    logoBg: '#eceff1',
    category: 'Dev Tools',
    company: 'Anthropic',
    price: 10,
    verdict: 'SURVIVED',
    threat: 'Claude Code & agentic coding CLIs',
    date: '2025-02-24',
    votes: 1890,
    tagline: 'Autocomplete is commoditized, but the IDE integration keeps it alive.',
    backstory:
      'Copilot popularized inline code completion. Agentic tools like Claude Code changed the game from "complete this line" to "implement this feature" — pressuring the value of pure autocomplete. But Copilot survived by absorbing the shift: it added chat, agents, and multi-model support, and its deep GitHub/IDE integration is hard to dislodge.',
    alternatives: [
      { name: 'Claude Code', url: 'https://claude.com/claude-code', note: 'Agentic CLI that edits, runs, and tests your repo.' },
      { name: 'Cursor', url: 'https://cursor.com', note: 'AI-native editor with a free tier.', free: true },
    ],
  }),
  make({
    slug: 'perplexity',
    name: 'Perplexity Pro',
    logoBg: '#e1f5fe',
    category: 'Search',
    company: 'OpenAI',
    price: 20,
    verdict: 'WOUNDED',
    threat: 'ChatGPT Search + native web browsing',
    date: '2024-10-31',
    votes: 970,
    tagline: 'Answer-engine search is now bundled into every big chatbot.',
    backstory:
      'Perplexity built a beloved answer engine — cited, fast, conversational. Then ChatGPT Search and Gemini shipped native web browsing with citations, folding the core feature into subscriptions people already hold. Perplexity is wounded but fighting: its focused UX, source transparency, and Comet browser give it identity beyond "search in a chatbot".',
    alternatives: [
      { name: 'ChatGPT Search', url: 'https://chat.openai.com', note: 'Bundled web search with citations.', free: true },
      { name: 'Gemini', url: 'https://gemini.google.com', note: 'Grounded answers backed by Google Search.', free: true },
    ],
  }),
  make({
    slug: 'otter-ai',
    name: 'Otter.ai',
    logoBg: '#e8eaf6',
    category: 'Voice & Audio',
    company: 'OpenAI',
    price: 17,
    verdict: 'WOUNDED',
    threat: 'Whisper + native meeting transcription',
    date: '2023-09-01',
    votes: 560,
    tagline: 'Transcription got 40x cheaper the day Whisper shipped.',
    backstory:
      'Otter.ai sells meeting transcription and summaries. OpenAI\'s Whisper made accurate speech-to-text almost free, and every meeting platform (Zoom, Teams, Meet) now ships native transcription and AI recaps. Otter survives on its live-notes UX and integrations, but the pricing power is gone.',
    alternatives: [
      { name: 'Whisper', url: 'https://github.com/openai/whisper', note: 'Open-source, run it locally for free.', free: true },
      { name: 'Native Zoom/Meet recaps', url: 'https://zoom.us', note: 'Built into the meeting tools you already pay for.' },
    ],
  }),
  make({
    slug: 'descript',
    name: 'Descript',
    logoBg: '#f3e5f5',
    category: 'Voice & Audio',
    company: 'OpenAI',
    price: 24,
    verdict: 'SURVIVED',
    threat: 'Whisper + TTS voice cloning',
    date: '2024-03-29',
    votes: 720,
    tagline: 'The editing timeline is the moat, not the transcription.',
    backstory:
      'Descript edits audio/video by editing the transcript — a workflow that depends on transcription and voice synthesis, both now commoditized by Whisper and cheap TTS. But Descript survived because the actual product is a polished non-linear editor; the AI is a feature, not the whole thing. Good example of a tool that owns the workflow, not just the model call.',
    alternatives: [
      { name: 'CapCut', url: 'https://www.capcut.com', note: 'Free editor with AI captions and transcription.', free: true },
      { name: 'Whisper + DaVinci Resolve', url: 'https://www.blackmagicdesign.com/products/davinciresolve', note: 'Free pro editor + free transcription.', free: true },
    ],
  }),
  make({
    slug: 'quillbot',
    name: 'QuillBot',
    logoBg: '#e0f2f1',
    category: 'Writing',
    company: 'OpenAI',
    price: 10,
    verdict: 'KILLED',
    threat: 'GPT-4 paraphrasing for free',
    date: '2023-03-14',
    votes: 510,
    tagline: 'Paraphrasing is a one-line prompt now.',
    backstory:
      'QuillBot\'s hero feature was a paraphraser. "Rewrite this paragraph" is the single most trivial thing a modern LLM does, and it does it better, in any tone, for free. The standalone paraphrasing SaaS has little room left above the free chat box.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Paraphrase in any tone, free.', free: true },
      { name: 'Claude', url: 'https://claude.ai', note: 'Nuanced rewrites with better context.', free: true },
    ],
  }),
  make({
    slug: 'mem',
    name: 'Mem',
    logoBg: '#fff8e1',
    category: 'Productivity',
    company: 'OpenAI',
    price: 15,
    verdict: 'KILLED',
    threat: 'Long-context chat + memory features',
    date: '2024-04-30',
    votes: 380,
    tagline: 'The "AI second brain" got absorbed into the assistants themselves.',
    backstory:
      'Mem promised an AI note-taker that surfaces the right note at the right time. As ChatGPT and Claude added persistent memory and huge context windows, the standalone "AI-organized notes" pitch lost its edge. Mem restructured and its original consumer app faded.',
    alternatives: [
      { name: 'ChatGPT Memory', url: 'https://chat.openai.com', note: 'Persistent memory across conversations.', free: true },
      { name: 'Obsidian', url: 'https://obsidian.md', note: 'Local-first notes you actually own.', free: true },
    ],
  }),
  make({
    slug: 'chatbase',
    name: 'Chatbase',
    logoBg: '#e3f2fd',
    category: 'Support',
    company: 'OpenAI',
    price: 40,
    verdict: 'WOUNDED',
    threat: 'Assistants API + native RAG',
    date: '2023-11-06',
    votes: 290,
    tagline: '"Train a chatbot on your docs" is now a few API calls.',
    backstory:
      'Chatbase lets you build a support bot trained on your website. The Assistants API and off-the-shelf RAG make rolling your own trivial for any team with a developer, squeezing the no-code premium. Chatbase survives on the no-code convenience for non-technical founders, but the technical moat is thin.',
    alternatives: [
      { name: 'OpenAI Assistants API', url: 'https://platform.openai.com', note: 'Build your own doc-trained bot cheaply.' },
      { name: 'Chatwoot', url: 'https://www.chatwoot.com', note: 'Open-source support suite you can self-host.', free: true },
    ],
  }),
  make({
    slug: 'writesonic',
    name: 'Writesonic',
    logoBg: '#fbe9e7',
    category: 'Marketing',
    company: 'OpenAI',
    price: 20,
    verdict: 'KILLED',
    threat: 'Free GPT-4o content generation',
    date: '2023-11-06',
    votes: 340,
    tagline: 'Another GPT wrapper squeezed by the free tier below it.',
    backstory:
      'Writesonic offered SEO articles and ad copy via a GPT wrapper. Like its peers it got compressed between free chatbots and dedicated content platforms, forcing a pivot toward all-in-one "AI marketing" bundles to justify the subscription.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Covers most SEO and ad copy needs.', free: true },
      { name: 'Claude', url: 'https://claude.ai', note: 'Long-form articles with better structure.', free: true },
    ],
  }),
  make({
    slug: 'midjourney',
    name: 'Midjourney',
    logoBg: '#ede7f6',
    category: 'Design',
    company: 'OpenAI',
    price: 10,
    verdict: 'SURVIVED',
    threat: 'GPT-4o & DALL·E native image gen',
    date: '2025-03-25',
    votes: 1450,
    tagline: 'Native image gen is everywhere, but the aesthetic still wins.',
    backstory:
      'When GPT-4o shipped native image generation, everyone declared Midjourney dead. It survived because its distinctive aesthetic, community, and fine-grained controls still produce images people prefer. Proof that taste and a signature style are a real moat even against a bundled free feature.',
    alternatives: [
      { name: 'ChatGPT image gen', url: 'https://chat.openai.com', note: 'Native, conversational, good for iteration.' },
      { name: 'Stable Diffusion (local)', url: 'https://stability.ai', note: 'Free and self-hostable.', free: true },
    ],
  }),
  make({
    slug: 'zapier-ai',
    name: 'Zapier',
    logoBg: '#fff3e0',
    category: 'Productivity',
    company: 'Anthropic',
    price: 20,
    verdict: 'SURVIVED',
    threat: 'MCP + agentic tool use',
    date: '2024-11-25',
    votes: 880,
    tagline: 'Agents can call tools directly — but the integration catalog is the moat.',
    backstory:
      'Zapier\'s value is 7,000+ pre-built integrations. MCP and agentic tool use let assistants call APIs directly, threatening the "connect app A to app B" glue. Zapier survived by becoming an MCP host itself and leaning on the sheer breadth of its connector library, which is expensive to replicate.',
    alternatives: [
      { name: 'MCP servers', url: 'https://modelcontextprotocol.io', note: 'Let your assistant call tools directly.', free: true },
      { name: 'n8n', url: 'https://n8n.io', note: 'Open-source, self-hostable automation.', free: true },
    ],
  }),
  make({
    slug: 'elevenlabs',
    name: 'ElevenLabs',
    logoBg: '#eceff1',
    category: 'Voice & Audio',
    company: 'OpenAI',
    price: 5,
    verdict: 'SURVIVED',
    threat: 'OpenAI TTS voices',
    date: '2024-06-06',
    votes: 690,
    tagline: 'TTS got cheap, but quality and voice cloning still command a premium.',
    backstory:
      'OpenAI\'s cheap, good TTS pressured the whole voice-synthesis market. ElevenLabs survived on sheer quality, emotional range, low-latency streaming, and a voice-cloning library that developers standardized on. A rare case where being clearly best keeps pricing power intact.',
    alternatives: [
      { name: 'OpenAI TTS', url: 'https://platform.openai.com', note: 'Cheap, solid quality for most uses.' },
      { name: 'Coqui / Piper (local)', url: 'https://github.com/rhasspy/piper', note: 'Open-source TTS you can run offline.', free: true },
    ],
  }),
  make({
    slug: 'chatspot',
    name: 'ChatSpot',
    logoBg: '#fce4ec',
    category: 'CRM',
    company: 'OpenAI',
    price: 0,
    verdict: 'WOUNDED',
    threat: 'GPT-4 function calling over CRM data',
    date: '2024-05-13',
    votes: 210,
    tagline: 'Natural-language CRM queries are now a generic capability.',
    backstory:
      'ChatSpot let you query HubSpot in plain English. With function calling and MCP, "talk to your CRM" is a generic pattern any team can wire up. The differentiator collapses to whoever owns the underlying CRM data — which is the point HubSpot is now leaning on.',
    alternatives: [
      { name: 'Claude + CRM MCP', url: 'https://modelcontextprotocol.io', note: 'Query your CRM in natural language directly.', free: true },
    ],
  }),
  make({
    slug: 'rytr',
    name: 'Rytr',
    logoBg: '#e8f5e9',
    category: 'Writing',
    company: 'OpenAI',
    price: 9,
    verdict: 'KILLED',
    threat: 'Free ChatGPT tier',
    date: '2023-11-06',
    votes: 180,
    tagline: 'Budget GPT wrapper vs. a better free GPT.',
    backstory:
      'Rytr competed on price as a cheap AI writer. The problem with competing on price against a wrapper is that the free version of the underlying model is both cheaper and better. Little room to survive.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Free and better than any budget wrapper.', free: true },
    ],
  }),
  make({
    slug: 'lex',
    name: 'Lex',
    logoBg: '#e0f7fa',
    category: 'Writing',
    company: 'Anthropic',
    price: 12,
    verdict: 'WOUNDED',
    threat: 'Claude Artifacts + long-form drafting',
    date: '2024-06-20',
    votes: 260,
    tagline: 'AI-native writing editors face the assistants adding editors of their own.',
    backstory:
      'Lex is a beautiful AI-assisted writing editor. Claude Artifacts and ChatGPT Canvas brought a side-by-side drafting surface into the assistants themselves, pressuring standalone AI editors. Lex survives on writer-focused craft and a calmer, distraction-free UX.',
    alternatives: [
      { name: 'Claude Artifacts', url: 'https://claude.ai', note: 'Draft and edit long-form beside the chat.', free: true },
      { name: 'ChatGPT Canvas', url: 'https://chat.openai.com', note: 'Inline editing surface for documents.', free: true },
    ],
  }),
  make({
    slug: 'humata',
    name: 'Humata',
    logoBg: '#ffebee',
    category: 'Productivity',
    company: 'Anthropic',
    price: 10,
    verdict: 'KILLED',
    threat: 'Claude native document Q&A',
    date: '2024-03-04',
    votes: 150,
    tagline: 'Yet another "chat with your documents" tool absorbed upstream.',
    backstory:
      'Humata does document Q&A for research papers and contracts. With Claude\'s large context and native file upload — bundled into a plan people already have — the standalone version struggles to justify a separate subscription.',
    alternatives: [
      { name: 'Claude', url: 'https://claude.ai', note: 'Upload documents, ask questions, big context.', free: true },
    ],
  }),
  make({
    slug: 'tabnine',
    name: 'Tabnine',
    logoBg: '#eceff1',
    category: 'Dev Tools',
    company: 'Anthropic',
    price: 12,
    verdict: 'WOUNDED',
    threat: 'Free tiers of Copilot & agentic coders',
    date: '2024-09-10',
    votes: 220,
    tagline: 'Privacy-first completion squeezed between free and agentic.',
    backstory:
      'Tabnine\'s pitch was code completion with on-prem/private deployment. It\'s squeezed from above by agentic coding tools and from below by free completion tiers. Its surviving edge is the enterprises that legally cannot send code to a third-party cloud.',
    alternatives: [
      { name: 'Continue.dev', url: 'https://continue.dev', note: 'Open-source, bring your own model, run local.', free: true },
      { name: 'Claude Code', url: 'https://claude.com/claude-code', note: 'Agentic coding beyond completion.' },
    ],
  }),
  make({
    slug: 'gong',
    name: 'Gong',
    logoBg: '#fff8e1',
    category: 'CRM',
    company: 'OpenAI',
    price: 100,
    verdict: 'SURVIVED',
    threat: 'Whisper + GPT-4 call analysis',
    date: '2024-07-18',
    votes: 340,
    tagline: 'Call transcription is cheap; the revenue-intelligence layer is not.',
    backstory:
      'Gong records and analyzes sales calls. The transcription and summarization are now commodity, but Gong survives because the product is the revenue-intelligence system on top — deal risk scoring, forecasting, and the data network effect across every rep\'s calls. The AI is the easy part.',
    alternatives: [
      { name: 'Whisper + Claude', url: 'https://github.com/openai/whisper', note: 'Roll your own call summaries for cheap.', free: true },
      { name: 'Fireflies.ai', url: 'https://fireflies.ai', note: 'Cheaper meeting intelligence with a free tier.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-writer',
    name: 'ChatGPT Writer',
    logoBg: '#e8f5e9',
    category: 'Marketing',
    company: 'OpenAI',
    price: 8,
    verdict: 'KILLED',
    threat: 'Native email compose in Gmail/Outlook',
    date: '2024-02-01',
    votes: 130,
    tagline: 'Email drafting is a native feature in your inbox now.',
    backstory:
      'This browser extension drafted emails via GPT. Gmail (Gemini) and Outlook (Copilot) now draft emails natively inside the compose window. The extension\'s reason to exist mostly evaporated.',
    alternatives: [
      { name: 'Gmail smart compose', url: 'https://gmail.com', note: 'Native drafting in the inbox.', free: true },
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Paste context, get a draft.', free: true },
    ],
  }),
  make({
    slug: 'runway',
    name: 'Runway',
    logoBg: '#f3e5f5',
    category: 'Video',
    company: 'OpenAI',
    price: 15,
    verdict: 'SURVIVED',
    threat: 'Sora text-to-video',
    date: '2024-12-09',
    votes: 610,
    tagline: 'The pro creative tooling around the model keeps it relevant.',
    backstory:
      'Runway pioneered AI video. Sora raised the bar on raw generation, but Runway survived by being a creative suite — motion brush, camera controls, keyframing, and a workflow filmmakers actually use — rather than a single generate button. Owning the craft layer beats owning the model.',
    alternatives: [
      { name: 'Sora', url: 'https://openai.com/sora', note: 'Higher-fidelity raw generation.' },
      { name: 'Kling / Luma', url: 'https://lumalabs.ai', note: 'Competing video models with free credits.', free: true },
    ],
  }),
  make({
    slug: 'chatpdf-legal',
    name: 'Casetext',
    logoBg: '#efebe9',
    category: 'Legal',
    company: 'OpenAI',
    price: 65,
    verdict: 'SURVIVED',
    threat: 'GPT-4 legal reasoning',
    date: '2023-08-01',
    votes: 190,
    tagline: 'Legal AI needs guardrails general models won\'t give you.',
    backstory:
      'Casetext\'s CoCounsel was an early GPT-4-powered legal assistant (later acquired by Thomson Reuters). Raw GPT-4 can reason about law, but the liability, citation verification, and access to licensed case-law databases mean general chatbots aren\'t a drop-in replacement. Regulated verticals are a genuine moat.',
    alternatives: [
      { name: 'ChatGPT (with caution)', url: 'https://chat.openai.com', note: 'Fine for learning, risky for filings — verify everything.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-sheets',
    name: 'GPT for Sheets',
    logoBg: '#e8f5e9',
    category: 'Data & BI',
    company: 'OpenAI',
    price: 9,
    verdict: 'WOUNDED',
    threat: 'Native AI functions in Sheets & Excel',
    date: '2024-06-25',
    votes: 240,
    tagline: 'Spreadsheet AI add-ons vs. AI built into the spreadsheet.',
    backstory:
      'This add-on brought GPT formulas into Google Sheets. Google (Gemini in Sheets) and Microsoft (Copilot in Excel) now offer native AI functions, undercutting third-party add-ons that charge for API passthrough.',
    alternatives: [
      { name: 'Gemini in Sheets', url: 'https://workspace.google.com', note: 'Native AI in the spreadsheet.' },
      { name: 'Claude + CSV', url: 'https://claude.ai', note: 'Upload a CSV and analyze in chat.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-search-seo',
    name: 'Frase',
    logoBg: '#fbe9e7',
    category: 'Marketing',
    company: 'OpenAI',
    price: 15,
    verdict: 'WOUNDED',
    threat: 'GPT-4 SEO brief generation',
    date: '2024-01-15',
    votes: 170,
    tagline: 'SEO content briefs are increasingly a prompt away.',
    backstory:
      'Frase builds SEO content briefs and optimizes articles. As models got better at outlining and analyzing SERPs, part of the workflow became promptable. Frase survives on its SERP data integration and team workflows, but the writing-assist portion faces free alternatives.',
    alternatives: [
      { name: 'ChatGPT Search', url: 'https://chat.openai.com', note: 'Research SERPs and draft briefs.', free: true },
    ],
  }),
  make({
    slug: 'replit-ai',
    name: 'Replit',
    logoBg: '#eceff1',
    category: 'Dev Tools',
    company: 'Anthropic',
    price: 20,
    verdict: 'SURVIVED',
    threat: 'Agentic coding CLIs on local machines',
    date: '2025-01-20',
    votes: 720,
    tagline: 'The hosted environment + deploy loop is the differentiator.',
    backstory:
      'Local agentic coders can build apps on your machine, threatening cloud IDEs. Replit survived by leaning into Agent — a full build-and-deploy loop in the browser for people who don\'t want a local toolchain at all. The zero-setup hosting is the moat, not the code generation.',
    alternatives: [
      { name: 'Claude Code', url: 'https://claude.com/claude-code', note: 'Agentic coding in your own repo.' },
      { name: 'Cursor', url: 'https://cursor.com', note: 'Local AI editor.', free: true },
    ],
  }),
  make({
    slug: 'motion',
    name: 'Motion',
    logoBg: '#e8eaf6',
    category: 'Scheduling',
    company: 'OpenAI',
    price: 34,
    verdict: 'WOUNDED',
    threat: 'AI scheduling in native calendars',
    date: '2024-10-01',
    votes: 300,
    tagline: 'AI day-planning is creeping into the calendars themselves.',
    backstory:
      'Motion auto-schedules your tasks into your calendar. As Google and Microsoft add AI planning to their calendars, and assistants can arrange your day via MCP, the standalone auto-scheduler is under pressure — though its optimization engine still does something the natives don\'t, yet.',
    alternatives: [
      { name: 'Google Calendar + Gemini', url: 'https://calendar.google.com', note: 'Native scheduling help.', free: true },
      { name: 'Reclaim.ai', url: 'https://reclaim.ai', note: 'Free tier for smart scheduling.', free: true },
    ],
  }),
  make({
    slug: 'beautiful-ai',
    name: 'Beautiful.ai',
    logoBg: '#e0f7fa',
    category: 'Design',
    company: 'OpenAI',
    price: 12,
    verdict: 'WOUNDED',
    threat: 'GPT-4o deck generation',
    date: '2024-05-01',
    votes: 160,
    tagline: 'Smart-template decks vs. generate-me-a-deck.',
    backstory:
      'Beautiful.ai auto-designs slides as you type. AI deck generators and general models that output slide structure squeeze the low end, though its design-system guardrails still help non-designers ship on-brand decks.',
    alternatives: [
      { name: 'Gamma', url: 'https://gamma.app', note: 'AI decks with a free tier.', free: true },
    ],
  }),
  make({
    slug: 'wordtune',
    name: 'Wordtune',
    logoBg: '#e1f5fe',
    category: 'Writing',
    company: 'OpenAI',
    price: 10,
    verdict: 'KILLED',
    threat: 'Native rewrite in OS + free chatbots',
    date: '2024-06-10',
    votes: 200,
    tagline: 'Sentence rewriting is a system feature now.',
    backstory:
      'Wordtune rewrites sentences for tone and clarity. Exactly what OS-level writing tools and free chatbots do — for free. The standalone rewriter has little headroom left.',
    alternatives: [
      { name: 'Apple Intelligence', url: 'https://www.apple.com/apple-intelligence/', note: 'System rewrite, free on device.', free: true },
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Any tone, free.', free: true },
    ],
  }),
  make({
    slug: 'fathom',
    name: 'Fathom',
    logoBg: '#e8f5e9',
    category: 'Voice & Audio',
    company: 'OpenAI',
    price: 19,
    verdict: 'WOUNDED',
    threat: 'Native meeting AI recaps',
    date: '2024-04-15',
    votes: 250,
    tagline: 'Meeting notetakers face the meeting platforms themselves.',
    backstory:
      'Fathom records and summarizes meetings. Zoom, Meet, and Teams now ship native AI recaps, folding the feature into the meeting tool. Fathom survives on a generous free tier and slick CRM sync — but the core capability is now bundled elsewhere.',
    alternatives: [
      { name: 'Native meeting recaps', url: 'https://zoom.us', note: 'Built into the platform.' },
      { name: 'Fireflies.ai', url: 'https://fireflies.ai', note: 'Free tier notetaker.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-translate',
    name: 'DeepL',
    logoBg: '#e3f2fd',
    category: 'Writing',
    company: 'OpenAI',
    price: 9,
    verdict: 'SURVIVED',
    threat: 'GPT-4 multilingual translation',
    date: '2024-08-01',
    votes: 410,
    tagline: 'General models translate well, but specialist quality still wins.',
    backstory:
      'DeepL is beloved for translation quality. LLMs translate impressively and are bundled everywhere, but DeepL survived by staying clearly best for many language pairs, adding glossaries and document translation, and being the trusted default for professional translators. Specialist excellence beats generalist good-enough.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Great for casual translation with context.', free: true },
      { name: 'Google Translate', url: 'https://translate.google.com', note: 'Free and everywhere.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-resume',
    name: 'Kickresume',
    logoBg: '#fff3e0',
    category: 'Productivity',
    company: 'OpenAI',
    price: 8,
    verdict: 'KILLED',
    threat: 'GPT-4 resume writing',
    date: '2023-12-01',
    votes: 140,
    tagline: '"Write my resume" is a single prompt.',
    backstory:
      'AI resume builders charged for GPT-generated bullet points. A free chatbot writes and tailors a resume in seconds, leaving only the template/formatting layer — which plenty of free tools also cover.',
    alternatives: [
      { name: 'ChatGPT', url: 'https://chat.openai.com', note: 'Draft and tailor resumes free.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-support',
    name: 'Intercom Fin',
    logoBg: '#e8eaf6',
    category: 'Support',
    company: 'Anthropic',
    price: 39,
    verdict: 'SURVIVED',
    threat: 'Assistants API + RAG support bots',
    date: '2024-03-14',
    votes: 320,
    tagline: 'Anyone can build a support bot; few can build the support platform.',
    backstory:
      'Intercom\'s Fin resolves support tickets with AI. The bot itself is replicable with the Assistants API, but Intercom survived because the value is the whole support platform — inbox, routing, analytics, and the resolution guarantee — that the raw model doesn\'t provide.',
    alternatives: [
      { name: 'Chatwoot + LLM', url: 'https://www.chatwoot.com', note: 'Open-source helpdesk, add your own model.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-image-bg',
    name: 'Remove.bg',
    logoBg: '#f3e5f5',
    category: 'Design',
    company: 'OpenAI',
    price: 9,
    verdict: 'WOUNDED',
    threat: 'Native background removal everywhere',
    date: '2024-02-20',
    votes: 230,
    tagline: 'Background removal is a right-click in every tool now.',
    backstory:
      'Remove.bg productized one AI task extremely well. That task is now a native right-click in Photoshop, Canva, Figma, Preview, and every phone gallery. The standalone tool survives on API volume and batch use, but consumer demand cratered.',
    alternatives: [
      { name: 'Photopea / Canva', url: 'https://www.photopea.com', note: 'Free background removal built in.', free: true },
      { name: 'macOS/iOS lift subject', url: 'https://apple.com', note: 'Native on-device removal, free.', free: true },
    ],
  }),
  make({
    slug: 'chatgpt-data',
    name: 'Julius AI',
    logoBg: '#607d8b',
    category: 'Data & BI',
    company: 'OpenAI',
    price: 20,
    verdict: 'WOUNDED',
    threat: 'ChatGPT Advanced Data Analysis',
    date: '2024-05-13',
    votes: 280,
    tagline: 'Chat-with-your-data faces the chatbot that ships a Python sandbox.',
    backstory:
      'Julius analyzes spreadsheets via chat with charts. ChatGPT\'s Advanced Data Analysis (code interpreter) does the same inside a subscription people already hold. Julius survives on a friendlier data UX, but the core capability is bundled upstream.',
    alternatives: [
      { name: 'ChatGPT Data Analysis', url: 'https://chat.openai.com', note: 'Upload data, get charts, runs Python.' },
      { name: 'Claude + CSV', url: 'https://claude.ai', note: 'Analyze files conversationally.', free: true },
    ],
  }),
  make({
    slug: 'grok-companion',
    name: 'Character.AI',
    logoBg: '#ede7f6',
    category: 'AI Assistants',
    company: 'xAI',
    price: 10,
    verdict: 'WOUNDED',
    threat: 'Grok companions + custom GPTs',
    date: '2024-11-01',
    votes: 520,
    tagline: 'Persona chatbots vs. persona features in the big assistants.',
    backstory:
      'Character.AI pioneered persona chatbots. Custom GPTs, Grok\'s companion personalities, and Claude\'s projects let anyone spin up characters inside general assistants. Character.AI survives on community and its dedicated roleplay UX, but its core idea got absorbed. (Google later struck a licensing/talent deal with it.)',
    alternatives: [
      { name: 'Custom GPTs', url: 'https://chat.openai.com', note: 'Build your own persona bots.', free: true },
      { name: 'Grok', url: 'https://grok.com', note: 'Built-in companion personalities.' },
    ],
  }),
  make({
    slug: 'consensus',
    name: 'Consensus',
    logoBg: '#e1f5fe',
    category: 'Search',
    company: 'OpenAI',
    price: 12,
    verdict: 'WOUNDED',
    threat: 'ChatGPT Search over academic sources',
    date: '2024-10-31',
    votes: 190,
    tagline: 'AI research search meets the assistants that added citations.',
    backstory:
      'Consensus searches scientific papers and synthesizes findings with citations. As ChatGPT Search and Gemini added grounded, cited answers, the general-purpose research question is increasingly answerable in a chatbot. Consensus survives on its academic-only corpus and study-quality signals.',
    alternatives: [
      { name: 'ChatGPT Search', url: 'https://chat.openai.com', note: 'Cited answers over the web.', free: true },
      { name: 'Elicit', url: 'https://elicit.com', note: 'Research assistant with a free tier.', free: true },
    ],
  }),
  make({
    slug: 'pictory',
    name: 'Pictory',
    logoBg: '#fce4ec',
    category: 'Video',
    company: 'OpenAI',
    price: 23,
    verdict: 'WOUNDED',
    threat: 'Sora + native text-to-video',
    date: '2024-12-09',
    votes: 150,
    tagline: 'Script-to-video tools face general video models.',
    backstory:
      'Pictory turns scripts and blog posts into short videos with stock footage. General text-to-video and native editing AI threaten the templated approach, though its stock-footage automation and captioning keep it useful for volume social content.',
    alternatives: [
      { name: 'CapCut', url: 'https://www.capcut.com', note: 'Free auto-captions and templates.', free: true },
      { name: 'Sora', url: 'https://openai.com/sora', note: 'Generate footage instead of sourcing it.' },
    ],
  }),
  make({
    slug: 'chatgpt-code-review',
    name: 'CodeRabbit',
    logoBg: '#eceff1',
    category: 'Dev Tools',
    company: 'Anthropic',
    price: 15,
    verdict: 'SURVIVED',
    threat: 'Claude Code review in the terminal',
    date: '2025-03-01',
    votes: 410,
    tagline: 'You can review locally, but the PR-native workflow keeps it sticky.',
    backstory:
      'CodeRabbit reviews pull requests with AI. Agentic coders can review diffs locally, but CodeRabbit survived by living inside the GitHub PR flow the whole team already uses — inline comments, learnings, and CI integration that a local CLI doesn\'t replace.',
    alternatives: [
      { name: 'Claude Code review', url: 'https://claude.com/claude-code', note: 'Review diffs from your terminal.' },
    ],
  }),
  make({
    slug: 'chatgpt-slides',
    name: 'SlidesAI',
    logoBg: '#e0f7fa',
    category: 'Design',
    company: 'Google',
    price: 10,
    verdict: 'KILLED',
    threat: 'Gemini in Google Slides',
    date: '2024-08-01',
    votes: 120,
    tagline: 'A Slides add-on killed by AI inside Slides.',
    backstory:
      'SlidesAI generated slides from text as a Google Slides add-on. Gemini built directly into Google Slides removed the reason to install a third-party add-on that charged for the same thing.',
    alternatives: [
      { name: 'Gemini in Slides', url: 'https://workspace.google.com', note: 'Native slide generation.' },
      { name: 'Gamma', url: 'https://gamma.app', note: 'Free-tier AI decks.', free: true },
    ],
  }),
  make({
    slug: 'chatbot-builder',
    name: 'Botpress',
    logoBg: '#e8eaf6',
    category: 'Support',
    company: 'OpenAI',
    price: 79,
    verdict: 'SURVIVED',
    threat: 'Assistants API + agent frameworks',
    date: '2024-06-01',
    votes: 180,
    tagline: 'Building the bot got easy; operating it at scale did not.',
    backstory:
      'Botpress is a chatbot-building platform. The Assistants API makes a basic bot trivial, but Botpress survived by moving up the stack — orchestration, analytics, channel management, and deployment tooling for teams shipping bots in production. The build is easy; the ops are not.',
    alternatives: [
      { name: 'OpenAI Assistants API', url: 'https://platform.openai.com', note: 'Roll a simple bot yourself.' },
      { name: 'Rasa', url: 'https://rasa.com', note: 'Open-source conversational framework.', free: true },
    ],
  }),
];


// --- derived helpers (operate on a fetched array) --------------------------

export function totalMonthlyObsolete(apps: App[]): number {
  return apps.filter((a) => a.verdict !== 'SURVIVED').reduce((sum, a) => sum + a.price, 0);
}

export function verdictCount(apps: App[], v: Verdict): number {
  return apps.filter((a) => a.verdict === v).length;
}

export function getApp(apps: App[], slug: string): App | undefined {
  return apps.find((a) => a.slug === slug);
}

/** Categories actually present in the dataset, with counts + kill rate. */
export function categoryStats(apps: App[]) {
  const map = new Map<
    string,
    { name: string; slug: string; icon: string; color: string; total: number; killed: number; wounded: number; survived: number; spend: number }
  >();
  for (const a of apps) {
    const meta = categoryMeta(a.category);
    const key = a.category;
    if (!map.has(key)) {
      map.set(key, {
        name: key,
        slug: slugify(key),
        icon: meta.icon,
        color: meta.color,
        total: 0,
        killed: 0,
        wounded: 0,
        survived: 0,
        spend: 0,
      });
    }
    const row = map.get(key)!;
    row.total += 1;
    if (a.verdict === 'KILLED') row.killed += 1;
    else if (a.verdict === 'WOUNDED') row.wounded += 1;
    else row.survived += 1;
    if (a.verdict !== 'SURVIVED') row.spend += a.price;
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Per-AI-company breakdown. */
export function companyStats(apps: App[]) {
  const map = new Map<
    string,
    { name: Company; slug: string; color: string; total: number; killed: number; wounded: number; survived: number; spend: number }
  >();
  for (const a of apps) {
    const meta = COMPANY_META[a.company];
    if (!meta) continue;
    if (!map.has(a.company)) {
      map.set(a.company, {
        name: a.company,
        slug: meta.slug,
        color: meta.color,
        total: 0,
        killed: 0,
        wounded: 0,
        survived: 0,
        spend: 0,
      });
    }
    const row = map.get(a.company)!;
    row.total += 1;
    if (a.verdict === 'KILLED') row.killed += 1;
    else if (a.verdict === 'WOUNDED') row.wounded += 1;
    else row.survived += 1;
    if (a.verdict !== 'SURVIVED') row.spend += a.price;
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Group by calendar quarter of the launch that did the damage. */
export function timelineBuckets(apps: App[]) {
  const map = new Map<string, App[]>();
  for (const a of apps) {
    const d = new Date(a.date);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(a);
  }
  return [...map.entries()]
    .map(([key, list]) => ({
      key,
      year: Number(key.slice(0, 4)),
      quarter: Number(key.slice(-1)),
      apps: list.sort((a, b) => b.date.localeCompare(a.date)),
      killed: list.filter((a) => a.verdict === 'KILLED').length,
      spend: list.filter((a) => a.verdict !== 'SURVIVED').reduce((s, a) => s + a.price, 0),
    }))
    .sort((a, b) => (b.year - a.year) || (b.quarter - a.quarter));
}

/** Every distinct free/cheap replacement mentioned across the dataset. */
export function alternativeIndex(apps: App[]) {
  const map = new Map<string, { name: string; url: string; free: boolean; notes: string[]; replaces: { name: string; slug: string }[] }>();
  for (const a of apps) {
    for (const alt of a.alternatives ?? []) {
      const key = alt.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: alt.name, url: alt.url, free: !!alt.free, notes: [], replaces: [] });
      }
      const row = map.get(key)!;
      if (alt.free) row.free = true;
      if (alt.note && !row.notes.includes(alt.note)) row.notes.push(alt.note);
      row.replaces.push({ name: a.name, slug: a.slug });
    }
  }
  return [...map.values()].sort((a, b) => b.replaces.length - a.replaces.length);
}

/** Rough "what this archive says you could stop paying for" number. */
export function savings(apps: App[]) {
  const killed = apps.filter((a) => a.verdict === 'KILLED');
  const wounded = apps.filter((a) => a.verdict === 'WOUNDED');
  const monthly = killed.reduce((s, a) => s + a.price, 0);
  const woundedMonthly = wounded.reduce((s, a) => s + a.price, 0);
  return {
    killedCount: killed.length,
    monthly,
    yearly: monthly * 12,
    woundedMonthly,
    total: monthly + woundedMonthly,
  };
}

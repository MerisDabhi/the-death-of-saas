# The Death of SaaS

A searchable, filterable casualty archive of SaaS tools rated **KILLED / WOUNDED / SURVIVED**
against the native AI features shipped by OpenAI, Anthropic, Google, Microsoft, Meta and xAI.

Built with **Astro + React islands + Tailwind** — static-first for fast loads, with interactivity
(search, filters, sort, compare, votes) shipped only as small client islands.

## Stack

- **Astro 5** — static site generation, zero JS by default
- **React 18** — interactive islands only (`DeathList`, `CompareTool`, `VoteButton`,
  `SponsorRailIsland`, `SponsorSlots`, and the `/live` dashboard)
- **Tailwind CSS 3** — all colour comes from CSS variables in `src/styles/global.css`
- **Supabase** — the live dataset, votes, and submission queue
- Fonts: Instrument Serif (display) + Inter (UI) + Geist Mono (data/labels)

## Commands

```bash
npm install     # install deps
npm run dev     # dev server → http://localhost:4321
npm run build   # static build → ./dist
npm run preview # preview the built site
```

## Design system — "Cold Archive"

Dark-first editorial. Near-black canvas, bone ink, one signal-green accent, and three fixed verdict
colours. Everything is driven by CSS custom properties so the light ("paper archive") theme is a
single class flip on `<html>`. `src/styles/global.css` is the source of truth — the values below
are a summary of it, so check there before quoting a hex:

| token | dark | light |
| --- | --- | --- |
| `--c-background` | `#08090B` | `#FAFAF7` |
| `--c-card` | `#14171B` | `#FFFFFF` |
| `--c-on-surface` | `#ECEEF1` | `#0C0D0F` |
| `--c-primary` | `#33E667` | `#00843A` |
| `--c-badge-yes` / `--c-badge-kinda` / `--c-badge-no` | the three verdict fills | darkened equivalents |

One caveat worth knowing before you reach for the accent: in the dark theme `--c-primary` and
`--c-badge-yes` are **the same green**. Anything painted with the accent therefore reads as a YES
verdict at a glance, so reserve it for actions and keep verdict colour on verdicts — two adjacent
figures in accent and badge-yes look like a rendering mistake rather than a distinction.

Rules of thumb when extending it:

- Never hardcode a hex in a component — use a Tailwind token (`bg-card`, `text-faint`,
  `border-hair`) or `rgb(var(--c-…))` so both themes stay correct.
- `.card` / `.card-i` / `.btn-primary` / `.btn-ghost` / `.chip` / `.label` are defined once in
  `global.css`; prefer them over re-deriving the same utility stacks.
- `.grid-bg` uses a CSS mask, so it must only ever be applied to an absolutely positioned
  decorative layer — putting it on a container clips every child.
- Material Symbols icons are hidden until the icon font is confirmed loaded (`html.icons-ready`),
  so a blocked or slow font never flashes raw ligature text.

## Verdicts and their reasoning

A verdict is a label; on its own it is worth no more than the marketing copy it
replaces. So nothing on this site prints a verdict without the reason for it.

`src/lib/verdict.ts` is the single source of that reasoning. `verdictCase(app)`
returns everything the UI needs:

| field | what it is |
| --- | --- |
| `answer` | `YES` / `KINDA` / `NOT REALLY` |
| `action` | what to do about it — "Cancel it — switch to ChatGPT" |
| `mechanism` | the named launch as its own sentence |
| `consequence` | what that launch means for this subscription — **stands alone** |
| `reason` | `mechanism` + `consequence`, the full sentence |
| `checks[]` | the four published criteria applied to this tool |
| `evidence` | which of announcement link / free replacement / 2+ hatches this entry has |
| `source` | `'editorial'` if a human wrote it, `'derived'` if it was composed |

Two rules govern that module, and both matter more than the prose reading well:

1. **Never invent a fact.** Every clause is assembled from fields the row already
   carries. A missing field makes the sentence shorter, never vaguer.
2. **Say where the sentence came from.** `App.reason` (Supabase column
   `verdict_reason`, see `supabase/verdict-reason.sql`) is a hand-written
   override; when it is null the sentence is composed, and the tool page and
   `/methodology` both say which the reader is looking at.

`threat` is a mix of noun phrases ("Assistants API + native RAG") and full
clauses ("Models can read a stack trace but cannot record the user session"), so
**never embed it as the object of a verb** — it always stands as its own
sentence. Same reason `consequence` never opens with "That" or "It": dense views
show it by itself, with nothing to refer back to.

Where the reasoning appears:

- `/app/[slug]` — `VerdictWhy.astro`: the action, the consequence, the four-row
  scorecard, the evidence ticks, and a "challenge this verdict" link.
- The list rows — the launch on the mono evidence line, the consequence below it.
- Cards, `AppTile`, `/graveyard` — the consequence.
- `/compare` — "Why that verdict" and "What to do" rows, plus the scoreboard.
- `/rss.xml`, `<meta name="description">` and the `Review` JSON-LD on each tool
  page.
- `/methodology` — the rules, the criteria, a worked example, and the archive's
  real evidence coverage, counted at build time rather than claimed.

**Do not put a per-verdict-class blurb back where a per-tool reason belongs.**
The tool pages used to print `VERDICT_META[v].blurb` under the heading "the
verdict" — the same three sentences for every KILLED tool. It read as reasoning
while carrying none, which is exactly the failure this system exists to fix.
`blurb` is still on `VERDICT_META` for places that describe the *category* of
answer rather than a tool.

### Challenging a verdict

Every verdict links to `/submit?challenge=<slug>&tool=&verdict=&cat=&co=&price=`,
which flips the submit form into challenge mode: banner, relabelled field,
pre-filled tool, and a verdict other than the disputed one preselected. The
tool name rides on the query string precisely so the page does not have to ship
a slug→name map for 1,300+ tools. Challenges land in the same `submissions`
table prefixed `[VERDICT CHALLENGE: /app/<slug>]`, so no schema change was
needed to tell them apart in review.

## Data

The live dataset lives in Supabase (`public.apps`). `src/lib/db.ts` fetches it at build time,
paginating past the 1000-row PostgREST limit, and **falls back to the bundled dataset**
(`src/data/apps.ts` + `src/data/apps-extra.ts`) if Supabase is unreachable — so an offline or
network-restricted build still produces a complete site instead of failing.

Schema notes:

- `price` is the **monthly** entry-level paid tier in USD. One-time and annual licences are stored
  as their monthly equivalent so the aggregate "$/mo at risk" figures stay meaningful.
- `company` is constrained to `OpenAI | Anthropic | xAI | Google | Meta | Microsoft`.
- `alternatives` is `jsonb`: `[{ name, url, note, free? }]`. The `free` flag is
  load-bearing: it drives criterion 03, the recommended action, and the wording
  of every KILLED/WOUNDED reason.
- `source_url` backs criterion 01. Coverage is currently the weakest of the three
  evidence signals and `/methodology` prints the real percentage rather than
  hiding it — filling these in is the highest-value data work on the archive.
- `verdict_reason` is optional (`supabase/verdict-reason.sql`) and overrides the
  composed reason for that row.
- Votes go through the `vote_app` RPC; submissions land in `public.submissions` for review.

## Live visitor dashboard (`/live`)

`/live` is a real-time, **country-level** analytics dashboard for this site: a rotating globe,
a "who's reading what right now" feed, and range-scoped charts. It is **public and linked**
(header, footer, sitemap, `robots.txt`) because it is the proof behind `/sponsor` — a prospective
sponsor can watch the traffic arrive instead of taking a number on trust. It was unlisted until
2026-08-27; if you ever hide it again, the switches are the `noindex` prop in `live.astro`, the
sitemap `filter` in `astro.config.mjs`, `robots.txt`, and the nav entries in
`Header.astro` / `Footer.astro`.

The page shell — headline, privacy explainer, sponsor call to action — is server-rendered Astro
markup in `src/pages/live.astro`, and the dashboard island is `client:load`, so the HTML is
complete before any JavaScript runs. Only the figures fill in.

How it fits together:

- **Collection** — `src/components/SiteTracker.astro` is rendered by `Layout.astro`, so every page
  posts a page view (plus a 30s heartbeat while the tab is visible) to the `track` Supabase edge
  function. Source of record: `supabase/functions/track/index.ts`; deployed with
  `verify_jwt = false`.
- **Privacy** — the edge function resolves the request IP to a two-letter country code
  (geojs.io, falling back to ipwho.is) and **discards the IP**; it is never stored or logged. The
  only identifier is a random uuid in the tab's `sessionStorage`, so there are no cookies and no
  cross-visit identity. `Do Not Track` / Global Privacy Control visitors are dropped client-side;
  known crawler user agents are dropped server-side. `localhost` is ignored unless you append
  `?track=1`.
- **Storage** — `public.live_sessions` + `public.live_events`, both RLS-enabled with **no
  policies**, so anon can neither read nor write them. Events older than 90 days are swept by
  `live_prune()`, called opportunistically from the edge function.
- **Reads** — two security-definer RPCs are the entire public surface: `live_pulse()` (who's on
  now, the feed, the globe markers; polled every 5s) and `live_stats(p_days)` (range aggregates
  and the time series; polled every 60s). The Supabase advisor flags both as anon-executable —
  that is intentional, exactly like `vote_app`.
- **Engaged vs raw** — `live_stats` returns the raw `visits` / `sessions` totals *and*
  `engaged_sessions` / `engaged_visits`, which count only sessions that opened a second page or
  were still present for the 30s heartbeat. A rendering crawler cannot clear that bar, so the
  engaged figure is the honest read of the raw one. Both are shown; `/sponsor` quotes both.
  It also returns `peak`, the busiest single bucket in the range.
- **Globe** — plain canvas 2D, no 3D library. `src/data/globe-land.ts` holds ~2,000 land points
  sampled from Natural Earth 110m (packed as base64 Int16), and `src/data/country-geo.ts` maps
  ISO-3166-1 alpha-2 to a country **centroid**. Visitors are plotted at their country's centroid,
  never at a real location. Both files are generated by `node scripts/build-globe-data.mjs` and
  should not be hand-edited. Rotation is one turn per two minutes; the graticule, the ticked
  bezel and its 8-second sweep are decoration and encode nothing. Everything stops under
  `prefers-reduced-motion`. The sphere radius is `size * 0.405` rather than half the box
  **because the bezel ticks live outside the limb** (out to `R * 1.21`) — raise the radius and
  they clip. A resize repaints immediately, since setting `canvas.width` clears the bitmap and a
  background tab gets no animation frames to redraw it.
- **Charts** — hand-rolled SVG, no chart library. Magnitude bars use a single hue (length carries
  the value); the three categorical slots are `--viz-1..3` in `global.css`, a palette validated for
  the lightness band, chroma floor, all-pairs CVD separation and 3:1 contrast in **both** themes.
  Country flags are real flag artwork from flagcdn.com — emoji flags do not render on Windows.
  The board shows **three** cards: traffic over time, visitors by country, top pages. The referrer,
  hour-of-day, device, browser, OS and language cards were **removed on 2026-08-27** at the user's
  request, along with the `StackedBar` component they were the only consumer of. `live_stats()`
  still returns `referrers` / `devices` / `browsers` / `os` / `languages` / `hours`, and the
  tracker still collects them — nothing was dropped server-side, so restoring a card is a
  front-end change only.

## Routes

```
/                       the death list (search, filters, card/table view, compare tray)
/app/[slug]             per-tool verdict, backstory, escape hatches
/graveyard              wall of everything rated KILLED
/timeline               quarter-by-quarter chronology of the launches
/compare                side-by-side of up to four tools (?tools=a,b,c)
/category/[slug]        per-category hub with kill rate + free replacements
/killed-by/[company]    per-AI-company hub
/methodology            the rules, the four criteria, a worked example, evidence coverage
/about /submit /sponsor /404 /rss.xml /og/[slug].png
/live                   public real-time visitor dashboard — the proof behind /sponsor
```

Filter state on the list is mirrored into the URL (`?q=&verdict=&cat=&co=&sort=&view=`), so any
view can be linked or shared.

## Sponsorship

Visit `/sponsor` for the available slots. Each **Email to book this slot** button opens the
visitor's mail client with the slot, the price and a ready-to-edit message. The contact address is
defined at the top of `src/pages/sponsor.astro` and `src/components/SponsorSlots.tsx`.

### Slots are priced per month — there is no weekly price

`sponsor_slots` holds exactly one price per slot, `monthly_cents`, and `sponsor_availability()`
returns `(slot_id, rail, rank, monthly_cents, taken, free_at)`. **There is no weekly price
anywhere in the schema.**

The UI used to declare `weekly_cents` on its row types and print it in three places — the rail's
"from $X / week" hint, the `$X / week` headline on every slot card, and a weekly/monthly plan
toggle that defaulted to weekly. Because a Supabase RPC result is *cast* (`data as Slot[]`) rather
than parsed, TypeScript could not catch that the column does not exist, so every one of those
rendered `$NaN` — including the subject and body of the booking email a prospective sponsor sends.
If you want to sell by the week, add the column to `sponsor_slots` and return it from
`sponsor_availability()` **first**; do not reintroduce a price the database cannot answer for.

Two rules keep this from coming back:

- **Every price goes through `usd()` in `src/lib/sponsors.ts`**, which returns `null` — not a
  string — for anything that is not a finite, non-negative number. Callers must decide what to
  render instead, so `$NaN` is unreachable by construction. `fromPrice()` does the same for
  "from $X / month" copy, and `/live` reads it from the same table rather than hardcoding a figure.
- **The row interfaces mirror the RPC signature, not the UI's wishes.** When you change an RPC,
  change the interface in the same commit and check it against
  `pg_get_function_result(p.oid)` in `pg_proc`.

### No unmeasured audience claims

The empty-slot card used to fall back to "Reach 40k builders" — the same invented figure that was
removed from `/sponsor` earlier for being unverifiable. It is gone. The rail now shows the real
monthly price or nothing.

The stat band under the `/sponsor` hero calls `live_stats(30)` at build time and prints page views,
engaged sessions and countries with a link to `/live`. If the build cannot reach Supabase it falls
back to archive figures (tools tracked / categories) **and changes its own caption**, because
"measured on this site, not estimated" is a claim about traffic and those numbers are not traffic.
**Do not put an unmeasured audience claim back on any of these surfaces.**

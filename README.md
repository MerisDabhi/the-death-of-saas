# The Death of SaaS

A searchable, filterable casualty archive of SaaS tools rated **KILLED / WOUNDED / SURVIVED**
against the native AI features shipped by OpenAI, Anthropic, Google, Microsoft, Meta and xAI.

Built with **Astro + React islands + Tailwind** — static-first for fast loads, with interactivity
(search, filters, sort, compare, votes) shipped only as small client islands.

## Stack

- **Astro 5** — static site generation, zero JS by default
- **React 18** — interactive islands only (`DeathList`, `CompareTool`, `VoteButton`, `ObsoleteCounter`)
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

Dark-first editorial. Near-black canvas, bone ink, one acid-lime accent, and three fixed verdict
colours. Everything is driven by CSS custom properties so the light ("paper archive") theme is a
single class flip on `<html>`:

| token | dark | light |
| --- | --- | --- |
| `--c-background` | `#08090B` | `#FAFAF7` |
| `--c-card` | `#14171B` | `#FFFFFF` |
| `--c-on-surface` | `#ECEEF1` | `#0C0D0F` |
| `--c-primary` | `#E9FF5A` | `#5A6E00` |
| `--c-killed` / `--c-wounded` / `--c-survived` | `#FF4438` / `#FFB63D` / `#35D6A4` | darkened equivalents |

Rules of thumb when extending it:

- Never hardcode a hex in a component — use a Tailwind token (`bg-card`, `text-faint`,
  `border-hair`) or `rgb(var(--c-…))` so both themes stay correct.
- `.card` / `.card-i` / `.btn-primary` / `.btn-ghost` / `.chip` / `.label` are defined once in
  `global.css`; prefer them over re-deriving the same utility stacks.
- `.grid-bg` uses a CSS mask, so it must only ever be applied to an absolutely positioned
  decorative layer — putting it on a container clips every child.
- Material Symbols icons are hidden until the icon font is confirmed loaded (`html.icons-ready`),
  so a blocked or slow font never flashes raw ligature text.

## Data

The live dataset lives in Supabase (`public.apps`). `src/lib/db.ts` fetches it at build time,
paginating past the 1000-row PostgREST limit, and **falls back to the bundled dataset**
(`src/data/apps.ts` + `src/data/apps-extra.ts`) if Supabase is unreachable — so an offline or
network-restricted build still produces a complete site instead of failing.

Schema notes:

- `price` is the **monthly** entry-level paid tier in USD. One-time and annual licences are stored
  as their monthly equivalent so the aggregate "$/mo at risk" figures stay meaningful.
- `company` is constrained to `OpenAI | Anthropic | xAI | Google | Meta | Microsoft`.
- `alternatives` is `jsonb`: `[{ name, url, note, free? }]`.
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
/about /submit /sponsor /404 /rss.xml /og/[slug].png
/live                   public real-time visitor dashboard — the proof behind /sponsor
```

Filter state on the list is mirrored into the URL (`?q=&verdict=&cat=&co=&sort=&view=`), so any
view can be linked or shared.

## Sponsorship

Visit `/sponsor` for the available plans. Each **Book this slot** button opens the visitor's mail
client with the plan name, price, and a ready-to-edit message. The contact address is defined at
the top of `src/pages/sponsor.astro`.

The stat band under the hero is **measured, not claimed**: `sponsor.astro` calls `live_stats(30)`
at build time and prints page views, engaged sessions and countries, with a link to `/live` so a
sponsor can check them against a page that updates every five seconds. If the build cannot reach
Supabase it falls back to archive figures (tools tracked / categories) rather than inventing
audience numbers. **Do not put an unmeasured audience claim back on this page** — it previously
read "40k+ monthly readers / 68% founders / 1 in 3 ships AI products", none of which came from
any data, and all of which a sponsor could disprove in one click on `/live`.

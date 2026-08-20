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

`/live` is a real-time, **country-level** analytics dashboard for this site: a rotating 3D globe,
a "who's reading what right now" feed, and range-scoped charts. It is **deliberately unlisted** —
not in the header, footer, sitemap or `robots.txt`. You get there by typing the URL.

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
- **Globe** — plain canvas 2D, no 3D library. `src/data/globe-land.ts` holds ~2,000 land points
  sampled from Natural Earth 110m (packed as base64 Int16), and `src/data/country-geo.ts` maps
  ISO-3166-1 alpha-2 to a country **centroid**. Visitors are plotted at their country's centroid,
  never at a real location. Both files are generated by `node scripts/build-globe-data.mjs` and
  should not be hand-edited. Rotation is one turn per two minutes and stops under
  `prefers-reduced-motion`.
- **Charts** — hand-rolled SVG, no chart library. Magnitude bars use a single hue (length carries
  the value); the three categorical slots are `--viz-1..3` in `global.css`, a palette validated for
  the lightness band, chroma floor, all-pairs CVD separation and 3:1 contrast in **both** themes.
  Country flags are real flag artwork from flagcdn.com — emoji flags do not render on Windows.

## Routes

```
/                       the death list (search, filters, card/table view, compare tray)
/app/[slug]             per-tool verdict, backstory, escape hatches
/graveyard              wall of everything rated KILLED
/timeline               quarter-by-quarter chronology of the launches
/compare                side-by-side of up to four tools (?tools=a,b,c)
/category/[slug]        per-category hub with kill rate + free replacements
/killed-by/[company]    per-AI-company hub
/stats                  aggregate statistics
/about /submit /sponsor /404 /rss.xml /og/[slug].png
/live                   unlisted real-time visitor dashboard (noindex, not in the sitemap)
```

Filter state on the list is mirrored into the URL (`?q=&verdict=&cat=&co=&sort=&view=`), so any
view can be linked or shared.

## Sponsorship

Visit `/sponsor` for the available plans. Each **Book this slot** button opens the visitor's mail
client with the plan name, price, and a ready-to-edit message. The contact address is defined at
the top of `src/pages/sponsor.astro`.

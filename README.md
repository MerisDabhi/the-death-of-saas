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
/about /submit /sponsor /sponsor/success /404 /rss.xml /og/[slug].png
/live                   public real-time visitor dashboard — the proof behind /sponsor
```

Filter state on the list is mirrored into the URL (`?q=&verdict=&cat=&co=&sort=&view=`), so any
view can be linked or shared.

## Sponsorship

`/sponsor` is **self-serve and monthly**. A buyer picks a free slot, picks 1 / 3 / 6 / 12 months,
types the card as it will appear, pays through Dodo Payments, and the card is in the rail seconds
later. Nobody emails anybody and nobody approves anything.

How a booking actually happens:

1. **`SponsorBooking.tsx`** reads `sponsor_availability()` for live prices and availability, then
   POSTs the form to the `sponsor-checkout` edge function and follows the checkout URL it returns.
2. **`sponsor-checkout`** (`supabase/functions/sponsor-checkout/index.ts`) validates the form,
   re-checks the slot is free, writes a `pending` row, and opens a Dodo checkout session. It reads
   the price from `sponsor_slots`, never from the request — a run of N months is the slot's
   one-month product bought at `quantity = N`, so the rate card lives in the database and nowhere
   else.
3. **`sponsor-webhook`** (`supabase/functions/sponsor-webhook/index.ts`) is the **only** place a
   booking becomes `active`. It verifies the Standard Webhooks HMAC, fails closed with no signing
   secret, guards against replay, and is idempotent so a retry cannot extend a run. It also handles
   `refund.succeeded` — money back means the card comes down.
4. **`/sponsor/success`** polls `sponsor_booking_status(uuid)` and flips from "placing your card" to
   "live" by itself, because Dodo redirects the buyer back before the webhook has usually landed.

Products are **one-time**, not subscriptions, so nobody is surprised by a renewal they did not ask
for. A "month" is 30 days everywhere: in the Dodo product copy, in the webhook, and on the page.

Data model:

- `sponsor_slots` — six rows, one per rail position (three a side). `monthly_cents` is the whole
  rate card — $54 / $42 / $30 / $24 / $18 / $15 a month, descending with prominence.
  `dodo_monthly_id` is the Dodo product each slot is sold through. Three a side rather than four
  **because a fourth card falls below the fold of the sticky rail on a 1400px laptop**, and a slot
  nobody scrolls to is a slot nobody renews; adding a seventh is one insert plus one Dodo product.
- `sponsor_bookings` — RLS on with **no policies**, because it holds buyer emails and payment ids.
  Everything public goes through three SECURITY DEFINER RPCs: `sponsor_rail()` (card data for the
  rails), `sponsor_availability()` (prices + what is free), and `sponsor_booking_status(uuid)`
  (one booking, by the unguessable id its own buyer was handed). A partial unique index on
  `slot_id where status = 'active'` is the real guard against double-selling a slot; a second one
  on `dodo_payment_id` stops one payment ever buying two runs.
- `expire_sponsor_bookings()` sweeps finished runs and abandoned checkouts. Both edge functions
  call it before they touch availability, so a slot whose run ended an hour ago sells again
  immediately.

**Required secrets.** The two functions are deployed but inert until these are set:

```bash
supabase secrets set DODO_API_KEY=...            # Dodo dashboard → Developer → API keys
supabase secrets set DODO_WEBHOOK_SECRET=whsec_... # Dodo dashboard → Webhooks → signing secret
supabase secrets set SITE_URL=https://thedeathofsaas.com   # optional, this is the default
```

The webhook endpoint is registered in Dodo against
`https://<project>.supabase.co/functions/v1/sponsor-webhook` for `payment.succeeded` and
`refund.succeeded`. To rehearse the flow without money, set `DODO_API_BASE` to the Dodo test host.

Changing a price is one `update` on `sponsor_slots.monthly_cents` **and** the matching Dodo
product — they must agree, because the buyer is shown the database figure and charged the Dodo one.

The rail's "from $X / month" hint on the open slot is baked in at build time by `getSlotPrices()`.
If a build cannot reach Supabase that would leave it priceless until the next deploy, so
`SponsorRailIsland` re-fetches `sponsor_availability()` in the browser — but **only when the
build-time map came back empty**, since that component renders on every page of the site.

The rail shows every sold card but **only one placeholder**, the cheapest open slot, with an
"Advertise" link under it. Three empty boxes down one margin reads as an ad farm; one plus a link
says the same thing and still sells.

Each paid card carries a soft tint of its own so a column reads as distinct products rather than
one box repeated. The hue comes from `hueFor()` / `railHues()` in `src/lib/sponsors.ts` and is fed
to `.sponsor-card` in `global.css` as `--sponsor-hue` — a pastel wash on paper, a deep stain on the
near-black canvas. Three things about it are deliberate:

- It is **hashed from the domain, not sampled from the favicon**: the icon sources send no CORS
  headers, so a canvas read of them taints and throws.
- The palette **excludes red (340–40°) and green (120–170°)**. Red is `--c-killed` and green is
  `--c-survived` and the brand accent, so either one would turn a paid placement into a verdict.
- `railHues()` nudges a repeat to the next free tint, because with six hues two adjacent sponsors
  collide about one time in six and two identically-washed cards are the sameness the tint exists
  to break.

Both `SponsorRailIsland` and the booking preview render the *same* markup, classes and hue, so what
a buyer proofreads is what the rail ships.

The stat band under the hero is **measured, not claimed**: `sponsor.astro` calls `live_stats(30)`
at build time and prints page views, engaged sessions and countries, with a link to `/live` so a
sponsor can check them against a page that updates every five seconds. If the build cannot reach
Supabase it falls back to archive figures (tools tracked / categories) rather than inventing
audience numbers. **Do not put an unmeasured audience claim back on this page** — it previously
read "40k+ monthly readers / 68% founders / 1 in 3 ships AI products", none of which came from
any data, and all of which a sponsor could disprove in one click on `/live`.

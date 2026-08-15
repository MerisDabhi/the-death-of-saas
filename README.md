# TheDeathOfSaaS

A searchable, filterable casualty list of SaaS tools rendered **KILLED / WOUNDED / SURVIVED** by
native AI features from OpenAI, Anthropic, xAI, and Google.

Built with **Astro + React islands + Tailwind** — static-first for fast loads, with interactivity
(search, filters, sort, votes) shipped only as small client islands.

## Stack

- **Astro 5** — static site generation, zero JS by default
- **React 18** — used only for interactive islands (`DeathList`, `ObsoleteCounter`, `VoteButton`)
- **Tailwind CSS 3** — theme tokens ported from the original mockup (`tailwind.config.cjs`)
- Fonts: Space Grotesk (headlines) + JetBrains Mono (everything else)

## Commands

```bash
npm install     # install deps
npm run dev     # dev server → http://localhost:4321
npm run build   # static build → ./dist
npm run preview # preview the built site
```

## Sponsorship

Visit `/sponsor` to view the available plans. Each **Book this slot** button opens the visitor's
default email provider (Gmail, Outlook, Apple Mail, or another configured mail app) with the plan
name, price, subject, and a ready-to-edit message addressed to `merisdabhi00@gmail.com`.

The sponsor contact email is defined in `src/pages/sponsor.astro`.

## Structure

```
src/
  data/apps.ts          # the dataset + types (KILLED/WOUNDED/SURVIVED model)
  layouts/Layout.astro  # shell: header, footer, fonts
  components/
    DeathList.tsx       # search + filter + sort island (the core mechanic)
    ObsoleteCounter.tsx # count-up hero stat
    VoteButton.tsx      # optimistic local vote (front-end only)
    Header/Footer/SponsorRail.astro
  pages/
    index.astro         # home: hero, counter, verdict summary, the list
    app/[slug].astro    # per-tool detail page (backstory + alternatives)
    stats.astro         # aggregate stats
    alternatives.astro  # every "escape hatch" grouped by tool
    sponsor.astro       # sponsor tiers
    submit.astro        # nominate a casualty (front-end demo form)
    about.astro
```

## Data is placeholder

`src/data/apps.ts` is **editorial placeholder data** — verdicts, prices, and vote counts are
illustrative. Votes and submissions are front-end only. To go live:

1. Move `APPS` into a database (Supabase is a natural fit) or an Astro content collection.
2. Wire `VoteButton` and the submit form to real endpoints.
3. Add auth for the "sign in" flow.

-- ---------------------------------------------------------------------------
-- Optional: hand-written verdict reasons.
--
-- Every entry already shows *why* it carries the verdict it does. By default
-- that sentence is composed at build time from the fields the row already has
-- (src/lib/verdict.ts) — the named launch, its date, the listed replacements
-- and the price. This column is the override: fill it in and that entry shows
-- the editor's sentence instead, and /methodology counts it as editor-written.
--
-- The site works with or without this column: src/lib/db.ts reads
-- `verdict_reason` defensively, so an un-migrated database simply falls back to
-- the composed sentence for every row. Apply it when you want to start writing
-- reasons by hand.
--
--   psql "$DATABASE_URL" -f supabase/verdict-reason.sql
-- ---------------------------------------------------------------------------

alter table public.apps
  add column if not exists verdict_reason text;

comment on column public.apps.verdict_reason is
  'One sentence explaining this verdict, written by a human. Leave null to use '
  'the sentence composed from threat / launch_date / alternatives / price. '
  'Say what changed and what it means for the bill — the composed sentences in '
  'src/lib/verdict.ts are the house style to match.';

-- Reasons are published, so they are readable by anyone who can read the row.
-- No policy change is needed: `apps` is already anon-readable.

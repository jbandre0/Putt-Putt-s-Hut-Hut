# CLAUDE.md

Project rules for Claude Code. This file is public; personal context lives in
the git-ignored `CLAUDE.local.md`.

## What this is

Putt Putt's Hut Hut: a mobile-first web app for one household's disc golf
collection (300 to 500 discs), bags with flight-chart gap analysis, and a disc
flipping business with a plain-language dashboard. Used one-handed on an
iPhone. Hard deadline: usable by 2026-12-20.

## How to work

- Work in phases. Before coding a phase, post a short plan (files, data
  changes, risks). At the end of a phase, stop, summarize against the
  acceptance criteria, list deviations, and wait for approval.
- Commit small and often with clear messages. Never push: the owner pushes
  from GitHub Desktop.
- Log non-obvious choices in `DECISIONS.md`, and list known issues honestly.
- No em dashes anywhere: UI copy, docs, comments. Use commas, colons, hyphens.

## Stack

Vite + React 19 + TypeScript 5.9, react-router 7 (HashRouter), TanStack
Query and Virtual, Supabase (Postgres, Auth, Storage), IndexedDB via `idb`,
Vitest, PGlite for RLS tests. Deployed to GitHub Pages by
`.github/workflows/deploy.yml`.

## Rules that matter

- Money is integer cents. Dates are ISO strings. IDs are UUIDs.
- All money and inventory math is pure, unit-tested, and lives in
  `src/domain`. No money math in components.
- All data access goes through `DataAdapter` (`src/data/adapter.ts`).
- Nothing is hard deleted through the API. Soft delete with `deleted_at`.
- Keep `src/domain/types.ts` and `src/domain/defaults.ts` in sync with
  `supabase/migrations`. New tables need RLS, triggers, and a test in
  `supabase/tests/rls.test.ts`.
- The Supabase project is SHARED with other apps. Everything in the database
  is prefixed: `pphh_` tables, indexes and policies, the `pphh_private`
  schema, the `pphh-disc-photos` bucket. Never create unprefixed objects,
  install extensions, or run statements that touch the whole `public`
  schema. In code, tables keep short names; `dbTable()` in the Supabase
  adapter adds the prefix. New tables must also revoke anon access and get
  explicit grants (exactly what their policies allow) in a new migration:
  newer Supabase projects do not grant tables to the API roles by default.
- Never put secrets, real data, or personal info (names, emails) in the repo.
- Images are compressed in the browser before upload (about 1200px long edge,
  WebP with JPEG fallback, about 150 KB) plus a thumbnail.
- Big tap targets (48px), 16px inputs (stops iOS zoom), dark and light themes.
- No scraping, no third-party APIs that could vanish.

## Commands

`npm run dev`, `npm test`, `npm run typecheck`, `npm run build`.
Browser preview config: `.claude/launch.json` (name "web").

## Phases

0 Foundation, 1a Collection core, 1b Fast entry and import/export, 2 Bags +
flight chart + inventory audit, 3a Money engine (tests first), 3b Business
screens + wishlist, 3c Collection analytics, 4 Resilience and handoff (PWA,
offline read, backups, runbook, welcome, user guide). Offline write sync is
after Dec 20 unless there is time.

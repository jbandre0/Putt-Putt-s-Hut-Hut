# Putt Putt's Hut Hut

Live site: https://jbandre0.github.io/Putt-Putt-s-Hut-Hut/

A mobile-first web app for a disc golf collection, bags, and a disc flipping
business. Static site on GitHub Pages, data in Supabase (Postgres, Auth,
Storage), protected by Row Level Security.

This README is for developers. Owner operations (backups, keys, paused
projects, passwords) are in [RUNBOOK.md](RUNBOOK.md); the friendly how-to for
the people using the app is [USER_GUIDE.md](USER_GUIDE.md).

## Quick start (no Supabase needed)

```bash
npm install
npm run dev
```

With no Supabase variables set, the app runs in **on-device mode**: data is
saved in the browser (IndexedDB), there is no sign-in, and nothing syncs. Good
for building screens and testing.

Testing tools (500 fake discs) are under Settings. They are always visible in
dev; on a deployed site, tap the version number at the bottom of Settings five
times to show them.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm test` | Unit tests, including RLS tests on an embedded Postgres |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build into `dist/` |

## Project layout

```
src/
  app/          App shell, routes, layout, theme
  data/         DataAdapter interface + IndexedDB and Supabase adapters, hooks
  domain/       Types, defaults, pure logic (money math lands here in Phase 3)
  pages/        Screens
  ui/           Small shared components and icons
  styles/       Design tokens and global CSS
supabase/
  migrations/   Schema, RLS, triggers, storage policies (run in order)
  bootstrap.sql One-time household setup
  tests/        PGlite RLS tests + a live RLS check for the real project
src-sw/         Service worker (caches the app shell for offline use)
ops/backup/     Template for the PRIVATE backup repo (workflow + script)
public/brand/   Logo badge and app icons
```

## Connecting Supabase (one-time setup)

1. **Create the project.** At supabase.com, create a free project. Note the
   Project URL and the anon (or "publishable") key under Project Settings >
   API. Never copy the service role (or "secret") key anywhere in this repo.
2. **Run the migrations.** In the SQL Editor, paste and run each file in
   `supabase/migrations/` in order: `0001`, `0002`, `0003`, `0004`.
3. **Create the users.** Authentication > Users > Add user > Create new user.
   Use email and password, and tick "Auto Confirm User". Create the two
   household members plus one throwaway "outsider" account for testing.
4. **Close signups.** Authentication > Sign In / Providers: turn off "Allow
   new users to sign up". Keep the Email provider enabled.
5. **Set URLs.** Authentication > URL Configuration: Site URL is the Pages URL
   (for example `https://<user>.github.io/putt-putts-hut-hut/`). Add
   `http://localhost:5173` to Redirect URLs.
6. **Create the household.** Open `supabase/bootstrap.sql` in the SQL Editor,
   fill in the emails and first names (in the editor only, not in the repo),
   and run it once.
7. **Check the security.** Run `supabase/tests/rls_check.sql` with the three
   emails filled in. Every line should say PASS. It rolls back, so it leaves
   nothing behind.
8. **Local dev against Supabase.** Copy `.env.example` to `.env.local` and
   fill in the URL and anon key.

## Deploying to GitHub Pages

1. Publish the repo (public) from GitHub Desktop.
2. On GitHub: Settings > Pages > Build and deployment > Source: **GitHub
   Actions**.
3. Settings > Secrets and variables > Actions > **Variables** tab: add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. These are variables, not
   secrets, because the anon key is designed to be public. RLS is the lock.
4. Push to `main`. The workflow runs tests, builds with the right base path
   (`/<repo-name>/`), and deploys.

## Backups (one-time setup)

Follow [ops/backup/README.md](ops/backup/README.md): copy the workflow and
script into a new private repo, add the URL and service key as that repo's
secrets, and run it once from the Actions tab. It runs nightly after that and
keeps the free Supabase project active.

## Home screen app and offline

The build includes a web app manifest and a service worker (`vite-plugin-pwa`,
custom worker in `src-sw/`). The worker caches the app itself; data offline
comes from the React Query cache saved to IndexedDB (`src/data/offline.ts`).
Offline is read only. New deploys show a "Reload" prompt.

## Ground rules

- Money is integer cents. Dates are ISO strings. IDs are UUIDs.
- All money and inventory math lives in pure, unit-tested functions in
  `src/domain`. No money math in components.
- All data access goes through `DataAdapter`. Components never call Supabase
  directly.
- Nothing is hard deleted through the API. Rows get `deleted_at`, and every
  change lands in `audit_log`.
- No secrets, real data, or personal info in this repo. Names, the welcome
  note, and similar live in the database.
- No em dashes in UI copy, docs, or comments.
- Non-obvious choices go in `DECISIONS.md`.

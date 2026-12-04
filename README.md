# Putt Putt's Hut Hut

Live site: https://jbandre0.github.io/pphh/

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

This app shares a Supabase project with other apps. Everything it creates is
prefixed (`pphh_` tables, the `pphh_private` schema, the `pphh-disc-photos`
bucket) and it never changes anything else in the project.

1. **Open the project.** Note the Project URL and the anon (or "publishable")
   key under Project Settings > API. Never copy the service role (or
   "secret") key anywhere in this repo.
2. **Run the migrations.** In the SQL Editor, paste and run each file in
   `supabase/migrations/` in order: `0001` through `0006` (0006 gives the signed-in role access to the tables;
   without it every request says "permission denied").
3. **Create the users.** Authentication > Users > Add user > Create new user.
   Use email and password, and tick "Auto Confirm User". Create the two
   household members plus one throwaway "outsider" account for testing.
4. **Signups: leave as your other apps need them.** The sign-up switch is
   project-wide. If the other apps need open signup, leave it on: anyone who
   signs up is not in this app's household and sees nothing (tested). If no
   app needs it, turn it off (Authentication > Sign In / Providers).
5. **URLs.** No change needed: this app signs in with email and password, so
   it never uses the Site URL or redirect links. Leave them set for the other
   apps.
6. **Create the household.** Open `supabase/bootstrap.sql` in the SQL Editor,
   fill in the emails and first names (in the editor only, not in the repo),
   and run it once. It prints nothing: "Success. No rows returned" means it
   worked. To confirm, run `select * from pphh_household_members;`.
7. **Check the security.** Run `supabase/tests/rls_check.sql` with the three
   emails filled in (inside the single quotes). The Supabase editor hides
   notices, so the report comes back as an error message on purpose: look
   for seven PASS lines and "ALL CHECKS PASSED". The error also rolls back
   the one temporary test disc, so nothing is left behind.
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
comes from the React Query cache saved to IndexedDB (`src/data/offline.ts`),
filled ahead of time with every table and photo thumbnail
(`src/data/prefetch.ts`).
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

# Decisions

A running log of non-obvious choices. Newest phase at the bottom.

## Phase 0: Foundation (2026-11-29)

**D1. Email and password sign-in, no magic links.** On iPhone, a magic link
opens in Safari, not the installed home-screen app, and the two keep separate
storage, so the user would stay signed out of the app. Magic-link tokens also
arrive in the URL hash, which clashes with HashRouter. `detectSessionInUrl` is
off. Forgotten passwords are reset by the owner in the Supabase dashboard for
now (see RUNBOOK, Phase 4).

**D2. HashRouter.** GitHub Pages cannot rewrite deep links to `index.html`.
Hash routes (`/#/collection`) always work, including from a home-screen icon.

**D3. On-device mode.** With no Supabase variables, the app uses the IndexedDB
adapter with no sign-in. Screens can be built and tested without the backend,
and the same adapter becomes the offline cache later.

**D4. No hard deletes through the API.** There are no DELETE policies on app
tables. The adapter's `delete` sets `deleted_at`. Every insert, update, soft
delete, and restore is written to `audit_log` by a security-definer trigger.
This satisfies "never silently delete transactions" for every table and gives
offline sync the tombstones it needs.

**D5. Composite foreign keys.** Child rows reference `(household_id, id)` on
their parents, so a row can never link to another household's disc, bag, or
transaction, even if a policy were wrong. Tested.

**D6. `version` and `updated_at` triggers on every synced table.** Prepares for
offline write sync and conflict detection (Phase 4 or after). `household_id`
cannot change after insert.

**D7. Fees in basis points, snapshotted on the transaction.** Platform presets
store `fee_bps` (1325 = 13.25%) and `fee_fixed_cents`. They only prefill a
sale. The fee actually charged is saved on the transaction, so editing a
preset never rewrites history.

**D8. Purchase price lives on transactions, not on the disc.** One source of
truth for cost basis. A disc's provenance fields (date, source, new or used,
previous owner) live on the disc; the price comes from its linked buy
transaction. Discs with no linked purchase have an unknown cost, which reports
will flag rather than treat as free.

**D9. Only `allocated_cents` is stored per disc on a transaction.** Shipping
and tax shares are derived from it by the money engine (largest-remainder
rounding so cents always add up). To be confirmed or revised in Phase 3a.

**D10. No overhead expenses.** Dropped at the owner's request. The transaction
`type` check allows buy, sell, trade, refund. Per-sale shipping and fees are
still tracked on each sale.

**D11. Personal info stays out of the public repo.** Real names, the welcome
note, and the summary card name live in `household_settings` and
`household_members` (behind sign-in). `bootstrap.sql` uses placeholders that
are filled in only inside the Supabase SQL Editor. The `UI/` mockups folder and
`CLAUDE.local.md` are git-ignored.

**D12. Brand.** The gold-on-black "best" logo set is the brand. Layout cues
(sidebar, KPI tiles, cards, chips) come from the UI role-model mock, whose
green palette was not used. Dark theme is the default; a warm off-white light
theme matches the mock's feel. The Anton font is bundled (no runtime font
CDN) for the wordmark only. Body text uses the system font.

**D13. Test data from inside the app.** The 500-disc generator runs from
Settings > Testing tools while signed in, using the normal adapter. No service
role key is ever needed in this repo. Every fake disc is tagged `test-data`
and can be removed in one tap. On deployed builds the tools are hidden until
the version number is tapped five times.

**D14. Pinned TypeScript 5.9 and react-router 7.** TypeScript 7 (native
compiler) and react-router 8 are newer majors; the stable, well-known versions
lower risk for a fixed deadline.

**D15. Mold catalog has global and household rows.** `household_id` null means
a shared, read-only catalog row (seeded in Phase 1b). Custom molds belong to
the household.

**D16. Anon role gets nothing.** All policies target `authenticated`, and
`anon` has its table privileges revoked as defense in depth.

## Known issues (Phase 0)

- Photos are not included in the JSON export. Decide in Phase 1b (likely a
  separate photo backup).
- App icons are upscaled from a 240px crop of the logo sheet. The original
  800x800 icon file would give a sharper home-screen icon.
- Scroll smoothness was checked in a desktop browser with phone emulation
  (only about 21 rows exist in the page at any time). A real iPhone check is
  still needed.
- The Supabase adapter is type-checked but not yet exercised against a live
  project. RLS logic is tested on PGlite and the live check script.
- JS bundle is about 430 KB (135 KB gzipped), mostly supabase-js. Revisit in
  the Phase 4 performance pass.

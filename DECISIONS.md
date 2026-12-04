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

## Phase 1a: Collection core (2026-11-29)

**D17. Photo storage layout.** `<household>/<disc>/<uuid>.<ext>` with a
`<uuid>.thumb.<ext>` sibling. The first entry in `photo_paths` is the cover.
Deleting a single photo removes its files (photos are not records, so there is
nothing to soft delete). Soft deleting a disc keeps its photos so undo works.

**D18. Compression ladder.** Long edge 1200px, WebP at quality 0.82 stepping
down to 0.58 until the file is under about 160 KB; thumbnail 320px under about
30 KB. If the browser cannot encode WebP (older Safari), it falls back to JPEG
automatically. Measured on a 12 MP, 4.9 MB test image: 49 KB main, 2 KB thumb.

**D19. Flight number inputs are `type=number`.** On iPhone this shows the
keyboard that has a minus sign (needed for turn). Commas are accepted as
decimal points and values round to one decimal, matching `numeric(3,1)`.

**D20. Status is editable directly for now.** The proper list and sell flows
(Phase 3b) will change status together with a transaction. Until then the
form lets him set it by hand.

**D21. Collection defaults to "in the hut".** Owned and listed discs show by
default; sold, traded, gifted, and lost discs appear through the Status filter.

**D22. Where view state lives.** Filters stay in memory while moving around
the app. Sort and grid or list are remembered per device. Saved views are
stored in the database, so both household members see them.

**D23. Learning from his own collection.** Typing a mold he already owns fills
in brand, type, and flight numbers from the most recently edited match. The
shared mold catalog adds to this in Phase 1b.

**D24. Locations are removed only when empty.** Bulk move arrives in Phase 1b.

**D25. Condition changes are logged.** Changing condition on the edit form
writes a condition log entry automatically, and the detail page has a quick
"Log condition" entry for wear and flight changes.

## Known issues (Phase 1a)

- Photo compression was tested with a generated image in desktop Chrome. Real
  iPhone photos and Safari's encoder are not yet tested.
- Photo display through Supabase signed URLs is not yet tested live.
- The bottom tab bar highlights nothing on Settings sub-pages.

## Phase 1b: Fast entry, import and export (2026-11-29)

**D26. The mold catalog is bundled, not seeded into the database.** About 120
common molds live in `src/domain/catalog/molds.ts`, so autocomplete works
offline and in on-device mode with no migration. Numbers were hand-curated
from memory of manufacturer-published values and are a starting point, not an
official database. The `mold_catalog` table now holds only his custom molds,
which win over the bundled list.

**D27. Custom molds are learned automatically.** When a disc with a mold the
catalog doesn't know is saved through quick add or import (with a type and
speed), it is stored as a custom mold. Settings > Molds lets him fix numbers.

**D28. Price paid creates a real purchase.** Quick add and import record a
buy transaction plus a disc link for each disc with a price, dated the
acquired date (or today). This keeps transactions the single source of cost
basis (D8). Import marks these "Imported from spreadsheet".

**D29. Undo for adding is different from removing.** "Undo" right after
quick add, or "Undo this import", soft-deletes the discs and the purchases
recorded with them. Normal removal keeps money history. Locations created by
an import stay after an undo.

**D30. Import tags every disc** `import-YYYY-MM-DD` so a batch can be found,
filtered, or undone together. When a mold is known but its numbers are
missing, they come from the catalog; when nothing is known but a speed, the
type is guessed from speed (with a note in the preview).

**D31. Remembered quick-add fields are per device** (brand, plastic, keeper or
flip, condition, location) in localStorage.

**D32. Batch photos: one photo, one draft.** Extra photos for a disc can be
added on its page afterward.

**D33. Bulk edits use one upsert of full rows** (chunked by the adapter), not
one request per disc, and offer Undo by writing the previous rows back.

**D34. Backups are two files.** The JSON backup holds every row (including
soft-deleted ones and history) and settings. Photos go in a separate .zip
(stored without recompression). Restoring into a different household rewrites
household ids and photo paths. "Last backup" shows on Home when older than
14 days and always on Settings. Restoring counts as a backup.

**D35. Downloads on iPhone home-screen app use the share sheet** ("Save to
Files"), because a plain download link can do nothing there.

## Known issues (Phase 1b)

- Catalog flight numbers are from memory of published values; some may be off
  by a half step. Personal and custom numbers override them.
- Photo zip export loads every photo into memory; fine for hundreds of photos
  on a computer, may be slow on a phone.
- The iPhone share-sheet download path is untested on a real device.
- Header row text on very narrow phones wraps ("3 discs / Clear filters").

## Phase 2: Bags, flight chart, inventory (2026-11-29)

**D36. Chart axes: stability (turn + fade) across, speed up.** His own flight
numbers are used whenever he has entered them. Bands: putter up to speed 3,
midrange to 6, fairway to 9, distance above; understable at -1 or less,
overstable at 2.5 or more, straight between. Dots are drawn inside the band
the analysis assigns (a speed 4 putter stays in the putter row), and labels
that would overlap are skipped. Tapping any dot names it.

**D37. Gaps and overlaps are suggestions.** Gaps are the empty cells of the
4 by 3 grid, each with a plain reason and the discs he already owns that would
fill it (keepers first). Off-center putter gaps are only mentioned when the bag
has room. Overlaps group discs within 1 speed, 1 glide, and 0.5 turn and fade;
same-mold groups are called out as likely backups.

**D38. Tap to add, no drag and drop.** Faster one-handed and no extra
library. The picker lists every disc in the hut (drafts excluded), shows
which other bag a disc is in, and stops at the bag's slot count.

**D39. A disc can be in several bags.** Bags are plans (tournament,
practice); the disc's location is where it physically is. Only one bag can be
active; switching turns the old one off first.

**D40. Inventory checks.** A check snapshots the discs expected at a location
or in a bag. Each is tapped Here or Missing; discs found that weren't expected
can be added. Finishing stamps `last_verified_at` on confirmed discs, can mark
missing discs lost or clear their location, and moves found discs there (or
adds them to the bag). Unchecked discs are left alone. "What's in the car"
appears on Home for every location of kind car, along with the active bag.

**D41. Collection gains a chart view** that plots whatever the current
filters show, so the same map works for the whole collection or a slice.

**D42. Import guesses a location's kind from its name** (car, bag, shelf,
storage, shipped) when it creates one.

## Known issues (Phase 2)

- Overlap groups can chain (A near B, B near C) into one larger group, which
  may list more discs than truly fly alike.
- The chart is a flat map, not flight-path curves. Curves can come later.

## Phase 3a: Money engine (2026-11-29)

All money math is in `src/domain/money/` as pure functions on integer cents.
The engine (`ledger.ts`) replays transactions in date order and produces
realized entries; the dashboard (`kpis.ts`) only adds entries up.

**D43. Allocation is largest remainder.** Every split (lot prices, shipping,
tax, fees) floors each exact share and hands leftover cents to the biggest
fractions, ties to the earlier disc. Shares always add up to the total
(tested on 5,000 random splits). All-zero weights split equally.

**D44. Cost basis per disc** = its price share + its share of the purchase's
shipping, tax, fees and other costs (split by price share). The basis is set
each time the disc is acquired, so a disc sold and bought back gets its new
cost. Re-acquiring also closes the door on returning an older sale.

**D45. Net proceeds** = price + shipping collected - fees - shipping paid -
other costs, each split across the discs in the sale by price share. Sales tax
on a sale is ignored: marketplaces collect and pay it.

**D46. Unknown cost is never free.** A sale of a disc with no recorded
purchase gets profit "unknown". It counts toward revenue and discs sold but is
left out of profit, cost of goods, margin and ROI, and is reported as its own
number ("N sales with unknown cost").

**D47. Trades** are a sale of each outgoing disc at its fair value and a
purchase of each incoming disc at its fair value. Shipping, fees and other
costs on a trade count against the outgoing side. Cash in a trade is recorded
as a separate sale or purchase (validation rejects an amount on a trade).

**D48. Refunds are dated when they happen.** The original month keeps its
sale; the refund month shows the reversal. A return reverses revenue and cost
for the returned discs (they go back in stock at their old cost) and records
what was really lost or kept: refund beyond the sale price, fees credited back
(new column `fees_refunded_cents`, migration 0005), return shipping, other
costs. A refund with no discs attached is a partial refund (buyer keeps the
disc) and is a cost against that sale. A refund of a purchase sends the disc
back to the seller.

**D49. Keepers** count only when sold: realized, flagged "from personal
collection", and left out of average days to sell. Inventory at cost covers
unsold flips only. Estimated value is a separate, labeled number.

**D50. Margin = profit / revenue, ROI = profit / cost of goods**, both over
known-cost entries only. Sell-through = flips sold in the period / (sold +
flips still in stock).

**Proof.** A hand-calculated 15-transaction fixture (lot, multi-disc sale,
trade, return with fee credit, keeper sale, unknown-cost sale, partial refund)
matches every total, month and platform to the cent. A property test runs 300
random histories and checks the accounting identity: cash = realized profit +
unknown-cost proceeds - cost of stock still held. That test found one bug
(returning an old sale after the disc was re-acquired), now fixed and covered.

## Phase 3b: Business screens and wishlist (2026-11-30)

**D51. Disc status follows the ledger.** After every money write (sale,
trade, refund, delete, restore, edit), discs touched by it get their status
set from the ledger: sold or traded when the ledger says it left, back to
"In the hut" when a return or deleted sale brings it back. Statuses set by
hand for other reasons (lost, gifted, listed while owned) are left alone.

**D52. Fee presets prefill only.** Platforms start as eBay, Facebook
Marketplace and Local cash with no fee set (fees change, so nothing is
hard-coded). A preset suggests the fee on price plus shipping collected,
rounded half up; the fee typed on the sale is what is saved.

**D53. The sale screen previews with the real engine.** "You keep" and
"Profit" run the hypothetical sale through `buildLedger`, so the preview
can never disagree with the dashboard.

**D54. Editing transactions is limited on purpose.** Date, platform, person
and notes are always editable; money fields only on single-disc buys and
sales. Multi-disc transactions are deleted and re-entered (the old one stays
in history). Delete is a soft delete with undo and a "Show deleted" ledger.

**D55. Writes are ordered, not atomic.** The REST API can't wrap a
transaction and its disc lines in one database transaction, so writes go new
discs, transaction, lines, disc changes, status sync. An interruption could
leave a transaction without lines; the dashboard flags it under "Needs a
look". A Postgres function could make this atomic later.

**D56. Charts.** Single-series bars, no legend (the title names it). Gains
are gold `#b8860b`, losses blue (`#4f74b8` light, `#4f86e8` dark); both pass
the dataviz palette checks in both themes, and direction from the zero line
carries the same meaning. Tap or hover for values; every chart has a table
view.

**D57. Wishlist "Found it"** creates the disc as a draft (flight numbers from
the catalog when the mold is known), records the purchase when a price is
given, and marks the wish acquired with links to both. Dropped wishes can be
wanted again.

**D58. The summary card's name lives in household settings** (Settings,
Business). It defaults to "The Rundown"; bootstrap.sql names it after the
partner.

**Acceptance.** Settings > Testing tools > Load money example loads the
15-transaction fixture. The dashboard (All time) showed profit $19.81,
revenue $217.99, cost of discs $139.94, fees $13.39, shipping net -$16.85,
margin 10%, ROI 14%, November -$8.65, and eBay -$11.69 / Facebook $22.50 /
Local $8 / Trades $1, matching the hand math to the cent. A live buy ($10 +
$2), sale ($25, $3 fee) and return ($2 fee credited) produced cost $12, then
profit $10, then -$1, as calculated.

## Known issues (Phase 3b)

- See D55: money writes are not atomic.
- Fee presets start empty; the owner needs to set the real fees once.
- Purchase returns (sending a bought disc back) are supported by the engine
  but have no screen yet.

## Phase 3c: Collection analytics (2026-11-30)

**D59. Stats count what is in the hut.** Owned and listed discs only; drafts
are counted separately ("not counted yet"), sold and deleted discs are left
out. Brand, mold and plastic tallies ignore case and stray spaces.

**D60. Growth uses the date acquired.** Discs with no date count toward the
starting total and are called out under the chart. The chart shows the last
24 months.

**D61. Average cost by mold comes from the ledger.** The engine now also
reports every acquisition (buy or trade-in) with its cost basis, so the
average uses exactly the same tested math as the dashboard. Most-sold molds
subtract returns.

**D62. Value over time is not built** (agreed v2): it needs a history of
estimates that does not exist yet.

**D63. Count charts reuse the money charts** with a count format and a single
gold hue. Keepers vs flips is a two-part bar with a legend (gold and blue,
the validated pair).

## Phase 4: Resilience and handoff (2026-11-30)

**D64. Keep-alive is the nightly backup.** Supabase documents pausing after
a week of "low activity" without a precise rule; community reports say real
queries count. The backup reads every table and writes `last_backup_at`
nightly, and commits daily so GitHub keeps the schedule alive. Not officially
guaranteed; Supabase emails a warning first and RUNBOOK covers restoring.

**D65. Backups live in a private repo** built from `ops/backup/`: every table
as JSON, a bundle the app restores directly, a photo mirror (new files only),
and `last-run.txt`. The script has no dependencies and was tested against a
mock Supabase (paging over 1,500 rows, nested photo folders, re-run skips
existing photos, auth headers, the settings update). The service key exists
only in that repo's secrets.

**D66. Offline is read only.** The query cache (tables, settings, members) is
persisted to IndexedDB for 30 days; household membership is remembered so the
app starts with no signal. Writes are disabled offline with a banner. Queued
offline editing is post-Christmas. Sign out clears the saved copy.

**D67. Our own service worker.** `vite-plugin-pwa` in injectManifest mode with
a 15-line worker (`src-sw/sw.ts`), because the generated worker embeds the
project path in a string and breaks on the apostrophe in this folder's name.
Updates wait for a "Reload" tap instead of swapping the app mid-edit.

**D68. Welcome note in the database.** Shown once per person per device,
editable by the owner in Settings, settable in `bootstrap.sql`. Never in the
repo.

**D69. Speed.** Supabase's library loads only when configured, and 21
screens load on demand. First load went from 704 KB (214 KB gzipped) to
568 KB (176 KB). React and the router make up most of what remains; the
service worker caches it after the first visit.

**D70. Accessibility.** axe-core run on twelve screens in both themes: fixed
low-contrast faint text (now 4.7:1 or better), light-theme gold and green
text, missing main landmarks and an h1 on Home, and a chart marked as an
image while containing buttons. Zero violations remaining on the screens
checked.

## Known issues (Phase 4)

- Install, offline startup, the update prompt and the backup workflow can only
  be fully proven on the live site and a real iPhone. Not done yet: waiting on
  the Supabase and GitHub setup.
- `npm audit` reports 4 moderate issues in a build-time dependency of the PWA
  plugin (minimatch via workbox-build). Nothing from it ships to the phone.
- Offline editing (queued writes with conflict handling) is not built.

## Shared Supabase project (2026-12-01)

**D71. The app shares a Supabase project with other apps, using prefixes.**
Every table, index, policy and trigger is `pphh_`; helper functions are in a
`pphh_private` schema; the bucket is `pphh-disc-photos`. In code, tables keep
short names and the Supabase adapter (`dbTable()`) and backup script add the
prefix, so on-device mode and the backup bundle format are unchanged.

**D72. Nothing project-wide.** The anon revoke now loops over `pphh_` tables
only (the original `revoke ... on all tables in schema public` would have
broken the other apps). The `pgcrypto` line was removed: it is not needed
(`gen_random_uuid()` is built in) and could have installed functions into the
shared public schema. A test creates a stand-in for another app's table and
function, runs every migration, and checks they are untouched, that anon
lost access only to `pphh_` tables, and that nothing unprefixed was created.

**D73. Sign-up and redirect settings belong to all apps.** The brief's
"signups off" is no longer this app's call. Safety does not depend on it:
anyone who signs up elsewhere is not a household member and sees nothing
(tested). This app uses email and password, so it needs no redirect URLs.

**D74. Shared limits and keys.** Storage (1 GB) and database (500 MB) are
shared with the other apps; the owner expects them to fit. The backup repo's
service key can read the whole project, though the script only reads this
app's tables and bucket.

## Table grants (2026-12-02)

**D75. Explicit table grants (migration 0006).** The first live security
check failed with "permission denied for table pphh_discs": this Supabase
project does not grant new tables to the API roles automatically (newer
projects changed this default). Row Level Security only chooses rows; the
role needs the table privilege first. Migration 0006 grants the signed-in
role exactly what each table's policies allow (no DELETE except household
members, audit log read only, nothing for signed-out visitors) and grants the
backup key's role access to this app's tables. It is safe to run twice and
only touches `pphh_` tables.

**D76. The test database no longer grants automatically.** The embedded test
setup used to copy the old automatic-grant behavior, which hid this bug. It
now starts with no grants, 13 tests failed until 0006 existed, and a new test
asserts the exact privileges per table. Tests that expected "0 rows affected"
for a hard delete now expect "permission denied", which is a stronger
guarantee.

## Short address (2026-12-02)

**D77. The repo is named `pphh`.** GitHub builds the Pages address from the
repo name, the path is case-sensitive, and the original name needed capital
letters to open. The app is now at https://jbandre0.github.io/pphh/. The
deploy workflow sets the base path from the repo name, so it adapted without
code changes; Actions variables and the Pages setting carried over. The old
address stopped working (GitHub Pages does not redirect). The backup repo
template still suggests `pphh-backups`.

## Typing negative flight numbers on an iPhone (2026-12-02)

**D78. Turn and fade get a sign button.** D19 claimed the iPhone number
keyboard has a minus sign. It does not: neither the number nor the decimal
pad has one, so turn (nearly always negative) could not be typed. Turn and
fade (and "how it flies for you") now have a minus/plus button beside a
digits-only box. Turn starts as minus, so typing 1.5 gives -1.5, and one tap
flips it for the rare positive turn; fade starts as plus. Zero never shows a
minus. A minus or plus typed on a computer keyboard also works. The button
returns to its default when the box is emptied or a new disc starts. Range
checks still apply (fade -1 to 6, turn -6 to 2). Used in the disc form, Quick
add, and custom molds; speed and glide are never negative so they are
unchanged. Flight fields are two across on phones to leave room.

## Offline copy fixes (2026-12-02)

**D79. Cache lifetime was silently 1 millisecond.** `gcTime` was set to 30
days (2.59 billion ms), above the longest delay a browser timer accepts
(2.147 billion ms, about 24.8 days). Timers over that limit fire immediately,
so data was removed from the cache as soon as no screen was showing it, and
the offline copy (saved from that cache) only held what the last screen
used. Found when a disc added earlier was missing when opening offline.
`gcTime` is now Infinity (`src/data/queryClient.ts`); the offline copy still
expires after 30 days. Tests assert the setting is usable, that the saved
copy keeps data after leaving a screen, and that the old setting loses it.

**D80. Opening offline an hour or more after last use showed the sign-in
screen.** The sign-in library refreshes an expired session, and when that
fails for lack of a connection it reports "nobody signed in". The app now
falls back to the user saved by the library (when the phone is offline or the
refresh failed with a network error), so the saved data and household load.
It only identifies the person: requests need a valid session again once
online, and the library refreshes it then. Sessions older than the 30 day
offline window are ignored. Not testable against real Supabase from here, so
the parsing is unit tested and the phone test is the proof.

**D81. Photos viewed on a phone are kept for offline.** Photos load through
private links that expire after an hour, which cannot be saved, so offline the
disc showed but its photo said "unavailable". The Supabase photo store now
downloads the picture the first time it is shown and keeps it in IndexedDB
(`src/data/photoCache.ts`, own database `pphh-photos`); later views, including
offline, use the saved copy with no network. Photo paths are unique and never
change, so a saved copy is always right. A just-uploaded photo is saved at
upload, deleting a photo deletes its copy, and signing out clears them. If the
download is refused (for example a browser restriction), it falls back to the
plain link as before. Only photos actually viewed are saved, not the whole
library. Needs the live phone to prove the download works against Supabase
storage's cross-origin rules; the fallback keeps online behavior unchanged
either way.

**D82. Photo lookups must run offline.** After D81 the photo showed a blank
box offline: the lookup waits for a connection by default, so it never reached
the saved copy. The lookup now runs regardless (`src/data/photoQuery.ts`,
`networkMode: 'always'`); with a saved copy it shows, without one it says
"unavailable". Reproduced and verified in the browser by switching the app
offline; tested, including a case that shows the old waiting behavior.

## Brand and plastic lists (2026-12-03)

**D83. Brand and plastic are type-ahead boxes fed by the supplied lists.** The
project owner sent 18 brands with their plastics
(`src/domain/catalog/brands.ts`, spellings kept as given). The boxes
(`src/ui/SuggestInput.tsx`) merge those with whatever is already on his discs,
most used first, and still accept anything typed. A phone's built-in
suggestion list was not enough: it is easy to miss on iPhone and cannot narrow
plastics to the chosen brand. Rules:

- Enter picks the highlighted line. If the box already holds a listed value
  exactly, Enter submits the form, so Quick add's "Enter saves" still works.
- Leaving a box after typing "esp" or "westside" tidies it to the listed
  spelling, so one maker does not become two in filters and stats.
- Changing brand clears the plastic only when it is clearly another maker's
  (listed or used elsewhere). Unknown plastics are left alone.
- Brand names compare loosely ("Westside" equals "Westside Discs"). The mold
  list now uses the supplied spelling. Gateway is in the mold list but not in
  the supplied brands; it is still suggested.
- Buying and trading gained a Brand box next to Plastic, filled in from the
  picked mold, so a mold the list does not know can still get its maker.

The Prodiscus list has both "Platinium" and "Platinum FLX". Kept as given
until the owner says otherwise.

## Known issues (offline)

- Data and small photos are loaded ahead of time (D84, D85). Full-size
  photos are offline only once viewed. Deleted transactions and edit history
  need a connection. Not yet checked on a real iPhone.

## Loading everything for offline (2026-12-04)

**D84. The whole collection is saved ahead of time.** Before this, only
screens opened while online had data offline. After sign-in, when the
connection returns, and when the app comes back to the front, every table,
settings and members are loaded into the offline copy
(`src/data/prefetch.ts`), skipping anything under 10 minutes old. One failed
table does not stop the rest.

**D85. Small photos are downloaded too.** The thumbnail of every disc photo
not already on the phone is fetched, with links signed in batches of 100 and
four downloads at a time. At about 30 KB at most each, 500 photos are under
15 MB, paid once per phone. Full photos are still saved only when viewed;
offline, a full photo that was never opened shows its thumbnail instead.

**D86. A failed refresh no longer removes saved data.** The saved copy
included only queries whose status was success, so a refresh that failed on a
weak signal dropped that table from the phone. It now keeps anything that has
data. Reproduced in a failing test first.

**D87. Sign out stops the loading and empties memory** before clearing the
saved copy, so nothing is written back afterward.

**Checked** against a local stand-in backend with made-up data: after one
online open, with the backend then unreachable and the app reloaded, Bags,
Business, the Ledger, a transaction, Wishlist, Collection and a disc page
showed their data and small photos without having been opened.

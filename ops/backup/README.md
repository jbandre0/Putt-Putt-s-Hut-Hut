# Backup repo template

These files go in a **separate, private** GitHub repo (for example
`pphh-backups`). Never put the service key in the public app repo.

## Set it up once

1. In GitHub Desktop: File > New repository, name it `pphh-backups`, then
   Publish repository with **Keep this code private** ticked.
2. Copy into that repo, keeping the folders:
   - `scripts/backup.mjs`
   - `.github/workflows/backup.yml`
3. Commit and push from GitHub Desktop.
4. On github.com, in the backup repo: Settings > Secrets and variables >
   Actions > New repository secret. Add two secrets:
   - `SUPABASE_URL`: the project URL (Supabase: Project Settings > API).
   - `SUPABASE_SERVICE_KEY`: the **service_role** key (or the new "secret"
     key). This key can read everything in the project, including the other
     apps that share it, which is why it only lives here. The script itself
     only reads this app's `pphh_` tables and `pphh-disc-photos` bucket.
5. Start the first run: Actions tab > Nightly backup > Run workflow, or push
   any change to this README from GitHub Desktop (that also starts it). It
   should finish green in a minute or two and commit `data/` and `photos/`.
   (The very first run, triggered by publishing, fails until step 4 is done.
   That is expected.)

From then on it runs every night by itself.

## What you get

- `data/pphh-backup.json`: restore it in the app, Settings > Backup >
  Choose a backup (JSON). This is the one that matters.
- `data/<table>.json`: every table, readable, with full history in git.
- `photos/`: every photo, restorable by zipping the household folder and
  using Settings > Backup > Restore photos (see RUNBOOK.md).
- `data/last-run.txt`: when it last ran.

## Why every night

Free Supabase projects pause after a week of low database activity, and the
free plan has no backups of its own. This job reads every table and writes
the "last backup" date in the app every night, which is both the backup and
the keep-alive. It also commits daily, which keeps GitHub from switching the
schedule off for inactivity.

# RUNBOOK

For the owner of Putt Putt's Hut Hut. What runs where, and what to do when
something needs attention. No coding needed except where SQL is shown; paste
those into Supabase's SQL Editor.

## What runs where

| Piece | Where | Cost |
|---|---|---|
| The app (web pages) | GitHub Pages, public repo `pphh` | Free |
| Data, sign-in, photos | Supabase free project, shared with other apps (this app's parts are all prefixed `pphh`) | Free (500 MB database, 1 GB storage, shared) |
| Nightly backup + keep-alive | Private repo `pphh-backups` (GitHub Actions) | Free |

The app's address is https://jbandre0.github.io/pphh/ (all lowercase, built
from the repo's name: renaming the repo changes the address, and the old one
stops working). Tell people to open it once and use Add to Home Screen.

Pushing to `main` in the app repo deploys automatically (Actions tab, "Test
and deploy"). The backup repo runs by itself every night.

## Restore from a backup

**Data only (most likely case: something was deleted or edited by mistake).**

1. In the `pphh-backups` repo on github.com, open `data/pphh-backup.json`.
   To go back to an older day, open the file's History and pick a version.
   Download it (the "Download raw file" button).
2. In the app: Settings > Backup and restore > Choose a backup (JSON).
3. Pick **Merge in** to add back what is missing, or **Replace everything**
   to make the app match the backup exactly. Replace never truly deletes:
   anything removed stays in history.

**Photos.**

1. In the backup repo, download the repo as a ZIP (Code > Download ZIP),
   unzip it, open the `photos` folder.
2. Right-click the folder inside it (a long id) > Compress. That makes a zip
   whose paths start with that folder.
3. In the app: Settings > Backup and restore > Restore photos (.zip).

**Everything (the Supabase project is gone).**

1. In a Supabase project (the shared one, or a new one), follow README.md,
   "Connecting Supabase" (migrations, users, bootstrap.sql).
2. Update the app repo's Actions variables (`VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`) and the backup repo's secrets to the new project.
   Re-run "Test and deploy" (Actions > Run workflow).
3. Sign in, then restore the JSON (Replace everything) and the photos as above.
   The app moves everything into the new household automatically.

## The project got paused

Supabase pauses free projects after about a week of low activity and emails a
warning first. The nightly backup reads every table and writes to the
database, which should prevent this, but Supabase does not publish the exact
rule, so it is not guaranteed.

If it happens:

1. Supabase dashboard > the project > **Restore project**. It takes a few
   minutes. Data is kept (Supabase's docs say paused projects can be restored
   for at least 90 days; check the dashboard for the exact date).
2. Backup repo > Actions > Nightly backup > Run workflow, to confirm all is well.

If pauses keep happening, the Supabase Pro plan never pauses.

## The nightly backup failed

GitHub emails the repo owner when a run fails. Open the backup repo >
Actions > the red run > read the last lines.

- `401` or `Invalid API key`: the service key changed. Update the
  `SUPABASE_SERVICE_KEY` secret (see Rotate keys).
- `503`, `paused`, or connection errors: see "The project got paused".
- A photo failed: usually temporary; the next night retries it.

## Rotate keys

Do this if a key may have leaked.

- **anon / publishable key** (public, in the app): Supabase > Project Settings
  > API keys > rotate or create a new one. Then app repo on github.com >
  Settings > Secrets and variables > Actions > Variables > update
  `VITE_SUPABASE_ANON_KEY`. Actions > Test and deploy > Run workflow.
- **service_role / secret key** (only in the backup repo): rotate it in the
  same Supabase screen, then update `SUPABASE_SERVICE_KEY` in the backup
  repo's secrets. Run the backup once by hand to check.
- Rotating the project's JWT secret signs everyone out; they sign in again.

## People and passwords

**Someone forgot their password.** Set a temporary one in the SQL Editor
(replace both values), then tell them to change it in Settings > Account:

```sql
update auth.users
set encrypted_password = crypt('TEMPORARY-PASSWORD-HERE', gen_salt('bf'))
where email = 'PERSON@EXAMPLE.COM';
```

**Make someone read only (or an editor again).** Roles: `owner`, `editor`,
`viewer`. Viewers see everything and change nothing.

```sql
update public.pphh_household_members
set role = 'viewer'
where user_id = (select id from auth.users where email = 'PERSON@EXAMPLE.COM');
```

**Add a person.** Create them in Authentication > Users (Create new user,
Auto Confirm), then:

```sql
insert into public.pphh_household_members (household_id, user_id, role, display_name)
select m.household_id, u.id, 'editor', 'FIRST NAME'
from public.pphh_household_members m, auth.users u
where m.role = 'owner' and u.email = 'NEW@EXAMPLE.COM'
limit 1;
```

The project is shared, so the sign-up switch belongs to all the apps. Someone
who signs up through another app is not in this household and sees nothing
here.

## Space

Supabase > Project > Usage shows database and storage, for all the apps in
the project together. Photos are shrunk to about 160 KB each, so 1 GB holds
roughly 6,000 photos. This app's database use will stay far under 500 MB for
years.

## The app on the phone

- Installed from Safari: Share > Add to Home Screen.
- When a new version is deployed, the app shows "A new version is ready" with
  a Reload button.
- With no signal it shows the data it saved last time, read only, with a
  banner saying so. Editing comes back the moment it is online.
- While online it saves all the data and a small version of every disc photo
  by itself. Settings > Offline copy shows what is saved, with a "Save now"
  button if something is missing. Full-size photos are saved once opened.
- The first time on each phone this downloads up to about 15 MB for 500
  photos, counted against the shared Supabase data allowance.
- Signing out clears the saved copy and saved photos on that phone.

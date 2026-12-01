-- Putt Putt's Hut Hut: one-time household setup
--
-- Run this ONCE in the Supabase SQL Editor, AFTER:
--   1. all files in supabase/migrations have been run in order, and
--   2. both people exist under Authentication > Users.
--
-- Fill in the four values below in the editor. Do not commit real emails
-- or names to the repo.

do $$
declare
  owner_email    text := 'OWNER_EMAIL_HERE';     -- the main player, role owner
  partner_email  text := 'PARTNER_EMAIL_HERE';   -- the partner, role editor
  owner_name     text := 'OWNER_FIRST_NAME';
  partner_name   text := 'PARTNER_FIRST_NAME';
  -- Optional: the note on the first-run welcome screen (editable later in Settings)
  welcome        text := null;

  owner_id    uuid;
  partner_id  uuid;
  hid         uuid;
begin
  select id into owner_id from auth.users where lower(email) = lower(owner_email);
  select id into partner_id from auth.users where lower(email) = lower(partner_email);
  if owner_id is null then raise exception 'No auth user with email %', owner_email; end if;
  if partner_id is null then raise exception 'No auth user with email %', partner_email; end if;

  if exists (select 1 from public.pphh_household_members where user_id in (owner_id, partner_id)) then
    raise exception 'One of these users already belongs to a household. Nothing changed.';
  end if;

  insert into public.pphh_households (name) values ('Putt Putt''s Hut Hut') returning id into hid;

  insert into public.pphh_household_members (household_id, user_id, role, display_name) values
    (hid, owner_id, 'owner', owner_name),
    (hid, partner_id, 'editor', partner_name);

  insert into public.pphh_household_settings (household_id, summary_card_name, welcome_note)
  values (hid, 'The ' || partner_name || ' Rundown', welcome);

  raise notice 'Household % created.', hid;
end;
$$;

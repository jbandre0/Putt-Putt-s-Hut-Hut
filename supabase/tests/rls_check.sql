-- Putt Putt's Hut Hut: live RLS check against the REAL Supabase project
--
-- Paste into the SQL Editor and fill in the three emails (inside the single
-- quotes). It acts as each user, checks what they can see and write, and
-- reports PASS or FAIL for each check.
--
-- HOW TO READ THE RESULT: the Supabase editor does not show Postgres notices,
-- so the report comes back as an ERROR message at the end on purpose. That
-- also rolls back the one temporary test disc, so nothing is left behind.
-- Look for "ALL CHECKS PASSED" in the message. Any "FAIL" line means stop and
-- ask for help.
--
-- Needs: the household from bootstrap.sql, plus a third "outsider" user that
-- is NOT in the household (any other account in the project works).

begin;

do $$
declare
  owner_email    text := 'OWNER_EMAIL_HERE';
  partner_email  text := 'PARTNER_EMAIL_HERE';
  outsider_email text := 'OUTSIDER_EMAIL_HERE';
  owner_id uuid; partner_id uuid; outsider_id uuid; hid uuid;
  n int;
  failures int := 0;
  report text := '';
begin
  select id into owner_id from auth.users where lower(email) = lower(owner_email);
  select id into partner_id from auth.users where lower(email) = lower(partner_email);
  select id into outsider_id from auth.users where lower(email) = lower(outsider_email);
  select household_id into hid from public.pphh_household_members where user_id = owner_id;
  if owner_id is null or partner_id is null or outsider_id is null or hid is null then
    raise exception 'Fill in all three emails (in single quotes) and run bootstrap.sql first';
  end if;

  -- A test disc written as the owner
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.pphh_discs (household_id, mold, notes) values (hid, 'RLS check disc', 'temporary');
  reset role;

  -- Partner can see and edit it
  perform set_config('request.jwt.claims', json_build_object('sub', partner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.pphh_discs where mold = 'RLS check disc';
  if n = 1 then report := report || E'\nPASS partner can read household discs';
  else report := report || format(E'\nFAIL partner sees %s test discs', n); failures := failures + 1; end if;
  update public.pphh_discs set notes = 'edited by partner' where mold = 'RLS check disc';
  get diagnostics n = row_count;
  if n = 1 then report := report || E'\nPASS partner can edit';
  else report := report || format(E'\nFAIL partner edit affected %s rows', n); failures := failures + 1; end if;
  reset role;

  -- Outsider sees nothing and cannot write
  perform set_config('request.jwt.claims', json_build_object('sub', outsider_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.pphh_discs where household_id = hid;
  if n = 0 then report := report || E'\nPASS outsider sees 0 discs';
  else report := report || format(E'\nFAIL outsider sees %s discs', n); failures := failures + 1; end if;
  select count(*) into n from public.pphh_households where id = hid;
  if n = 0 then report := report || E'\nPASS outsider cannot see the household';
  else report := report || E'\nFAIL outsider sees the household'; failures := failures + 1; end if;
  update public.pphh_discs set notes = 'hacked' where household_id = hid;
  get diagnostics n = row_count;
  if n = 0 then report := report || E'\nPASS outsider cannot edit';
  else report := report || format(E'\nFAIL outsider edited %s rows', n); failures := failures + 1; end if;
  begin
    insert into public.pphh_discs (household_id, mold) values (hid, 'intruder');
    report := report || E'\nFAIL outsider inserted a disc'; failures := failures + 1;
  exception when insufficient_privilege then
    report := report || E'\nPASS outsider insert blocked';
  end;
  select count(*) into n from storage.objects where name like hid::text || '/%';
  if n = 0 then report := report || E'\nPASS outsider sees no photos';
  else report := report || format(E'\nFAIL outsider sees %s photos', n); failures := failures + 1; end if;
  reset role;

  -- Report as an error: it is shown in the editor and rolls everything back.
  raise exception E'RLS CHECK RESULT (this "error" is expected, it just rolls back the test disc)\n%\n\n%',
    report,
    case when failures = 0 then 'ALL CHECKS PASSED' else failures || ' CHECK(S) FAILED' end;
end;
$$;

rollback;

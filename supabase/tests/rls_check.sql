-- Putt Putt's Hut Hut: live RLS check against the REAL Supabase project
--
-- Paste into the SQL Editor and fill in the three emails. It acts as each
-- user, checks what they can see and write, prints PASS/FAIL notices, and
-- ROLLS BACK everything at the end, so it leaves no data behind.
--
-- Needs: the household from bootstrap.sql, plus a third "outsider" user that
-- is NOT in the household (create it under Authentication > Users).

begin;

do $$
declare
  owner_email    text := 'OWNER_EMAIL_HERE';
  partner_email  text := 'PARTNER_EMAIL_HERE';
  outsider_email text := 'OUTSIDER_EMAIL_HERE';
  owner_id uuid; partner_id uuid; outsider_id uuid; hid uuid;
  n int;
  failures int := 0;
begin
  select id into owner_id from auth.users where lower(email) = lower(owner_email);
  select id into partner_id from auth.users where lower(email) = lower(partner_email);
  select id into outsider_id from auth.users where lower(email) = lower(outsider_email);
  select household_id into hid from public.pphh_household_members where user_id = owner_id;
  if owner_id is null or partner_id is null or outsider_id is null or hid is null then
    raise exception 'Fill in all three emails and run bootstrap.sql first';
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
  if n = 1 then raise notice 'PASS partner can read household discs';
  else raise notice 'FAIL partner sees % test discs', n; failures := failures + 1; end if;
  update public.pphh_discs set notes = 'edited by partner' where mold = 'RLS check disc';
  get diagnostics n = row_count;
  if n = 1 then raise notice 'PASS partner can edit';
  else raise notice 'FAIL partner edit affected % rows', n; failures := failures + 1; end if;
  reset role;

  -- Outsider sees nothing and cannot write
  perform set_config('request.jwt.claims', json_build_object('sub', outsider_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.pphh_discs where household_id = hid;
  if n = 0 then raise notice 'PASS outsider sees 0 discs';
  else raise notice 'FAIL outsider sees % discs', n; failures := failures + 1; end if;
  select count(*) into n from public.pphh_households where id = hid;
  if n = 0 then raise notice 'PASS outsider cannot see the household';
  else raise notice 'FAIL outsider sees the household'; failures := failures + 1; end if;
  update public.pphh_discs set notes = 'hacked' where household_id = hid;
  get diagnostics n = row_count;
  if n = 0 then raise notice 'PASS outsider cannot edit';
  else raise notice 'FAIL outsider edited % rows', n; failures := failures + 1; end if;
  begin
    insert into public.pphh_discs (household_id, mold) values (hid, 'intruder');
    raise notice 'FAIL outsider inserted a disc'; failures := failures + 1;
  exception when insufficient_privilege then
    raise notice 'PASS outsider insert blocked';
  end;
  select count(*) into n from storage.objects where name like hid::text || '/%';
  if n = 0 then raise notice 'PASS outsider sees no photos';
  else raise notice 'FAIL outsider sees % photos', n; failures := failures + 1; end if;
  reset role;

  if failures = 0 then raise notice 'ALL CHECKS PASSED';
  else raise notice '% CHECK(S) FAILED', failures; end if;
end;
$$;

rollback;

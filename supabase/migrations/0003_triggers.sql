-- Putt Putt's Hut Hut: triggers
--   * updated_at and version bump on every update
--   * household_id can never change after insert
--   * every write to app data lands in audit_log
--   * a household always keeps at least one owner

create or replace function pphh_private.touch_versioned()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.household_id is distinct from old.household_id then
    raise exception 'household_id cannot be changed';
  end if;
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

create or replace function pphh_private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function pphh_private.write_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  rec_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  rec_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  rec     jsonb := coalesce(rec_new, rec_old);
  act     text;
begin
  if tg_op = 'INSERT' then
    act := 'insert';
  elsif tg_op = 'DELETE' then
    act := 'delete';
  elsif (rec_old->>'deleted_at') is null and (rec_new->>'deleted_at') is not null then
    act := 'soft_delete';
  elsif (rec_old->>'deleted_at') is not null and (rec_new->>'deleted_at') is null then
    act := 'restore';
  else
    act := 'update';
  end if;

  -- Global catalog rows have no household and are not audited.
  if (rec->>'household_id') is null then
    return null;
  end if;
  -- Household itself is being deleted (cascade): nothing to log against.
  if not exists (select 1 from public.pphh_households h where h.id = (rec->>'household_id')::uuid) then
    return null;
  end if;

  insert into public.pphh_audit_log (household_id, table_name, row_id, action, actor, before, after)
  values (
    (rec->>'household_id')::uuid,
    tg_table_name,
    coalesce(rec->>'id', rec->>'user_id', rec->>'household_id')::uuid,
    act,
    auth.uid(),
    rec_old,
    rec_new
  );
  return null;
end;
$$;

create or replace function pphh_private.keep_one_owner()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner') then
    -- Deleting the whole household (cascade) is allowed.
    if not exists (select 1 from public.pphh_households h where h.id = old.household_id) then
      return case when tg_op = 'DELETE' then old else new end;
    end if;
    if not exists (
      select 1 from public.pphh_household_members m
      where m.household_id = old.household_id and m.role = 'owner' and m.user_id <> old.user_id
    ) then
      raise exception 'A household must keep at least one owner';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Wire up -------------------------------------------------------------------

create trigger households_touch before update on public.pphh_households
  for each row execute function pphh_private.touch_updated_at();

create trigger household_members_touch before update on public.pphh_household_members
  for each row execute function pphh_private.touch_updated_at();
create trigger household_members_owner_guard before update or delete on public.pphh_household_members
  for each row execute function pphh_private.keep_one_owner();
create trigger household_members_audit after insert or update or delete on public.pphh_household_members
  for each row execute function pphh_private.write_audit();

do $$
declare
  t text;
begin
  foreach t in array array[
    'pphh_household_settings', 'pphh_locations', 'pphh_platforms', 'pphh_mold_catalog', 'pphh_discs', 'pphh_disc_condition_log',
    'pphh_bags', 'pphh_bag_slots', 'pphh_transactions', 'pphh_transaction_discs', 'pphh_wishlist_items',
    'pphh_inventory_audits', 'pphh_inventory_audit_items', 'pphh_saved_views'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function pphh_private.touch_versioned()',
      t || '_touch', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function pphh_private.write_audit()',
      t || '_audit', t);
  end loop;
end;
$$;

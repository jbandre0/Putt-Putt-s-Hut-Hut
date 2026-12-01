-- Putt Putt's Hut Hut: Row Level Security
--
-- Model: a user can see rows of households they belong to. Owners and
-- editors can write. Viewers can only read. Nobody can hard delete
-- app data through the API (no DELETE policies), the app soft deletes by
-- setting deleted_at instead. The anon role gets nothing at all.

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies on household_members do not recurse)
-- ---------------------------------------------------------------------------

create or replace function pphh_private.is_member(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pphh_household_members m
    where m.household_id = hid and m.user_id = auth.uid()
  );
$$;

create or replace function pphh_private.can_write(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pphh_household_members m
    where m.household_id = hid and m.user_id = auth.uid() and m.role in ('owner', 'editor')
  );
$$;

create or replace function pphh_private.is_owner(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pphh_household_members m
    where m.household_id = hid and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- Safe text -> uuid cast for storage paths. Returns null instead of erroring.
create or replace function pphh_private.try_uuid(t text)
returns uuid language plpgsql immutable set search_path = ''
as $$
begin
  return t::uuid;
exception when others then
  return null;
end;
$$;

grant usage on schema pphh_private to authenticated;
grant execute on all functions in schema pphh_private to authenticated;

-- Defense in depth: the anon key must never read or write this app's tables.
-- Only pphh_ tables: the project is shared with other apps whose tables must
-- be left exactly as they are.
do $$
declare
  t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'S') and c.relname like 'pphh\_%'
  loop
    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Households and membership
-- ---------------------------------------------------------------------------

alter table public.pphh_households enable row level security;
create policy households_select on public.pphh_households
  for select to authenticated using (pphh_private.is_member(id));
create policy households_update on public.pphh_households
  for update to authenticated using (pphh_private.is_owner(id)) with check (pphh_private.is_owner(id));

alter table public.pphh_household_members enable row level security;
create policy members_select on public.pphh_household_members
  for select to authenticated using (pphh_private.is_member(household_id));
create policy members_insert on public.pphh_household_members
  for insert to authenticated with check (pphh_private.is_owner(household_id));
create policy members_update on public.pphh_household_members
  for update to authenticated using (pphh_private.is_owner(household_id)) with check (pphh_private.is_owner(household_id));
create policy members_delete on public.pphh_household_members
  for delete to authenticated using (pphh_private.is_owner(household_id));

alter table public.pphh_household_settings enable row level security;
create policy settings_select on public.pphh_household_settings
  for select to authenticated using (pphh_private.is_member(household_id));
create policy settings_update on public.pphh_household_settings
  for update to authenticated using (pphh_private.can_write(household_id)) with check (pphh_private.can_write(household_id));

-- ---------------------------------------------------------------------------
-- Standard household tables: read for members, write for owner/editor,
-- no hard delete.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'pphh_locations', 'pphh_platforms', 'pphh_discs', 'pphh_disc_condition_log', 'pphh_bags', 'pphh_bag_slots',
    'pphh_transactions', 'pphh_transaction_discs', 'pphh_wishlist_items',
    'pphh_inventory_audits', 'pphh_inventory_audit_items', 'pphh_saved_views'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (pphh_private.is_member(household_id))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (pphh_private.can_write(household_id))',
      t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (pphh_private.can_write(household_id)) with check (pphh_private.can_write(household_id))',
      t || '_update', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mold catalog: global rows (household_id null) readable by any signed-in
-- user and never writable through the API. Custom molds follow household rules.
-- ---------------------------------------------------------------------------

alter table public.pphh_mold_catalog enable row level security;
create policy mold_catalog_select on public.pphh_mold_catalog
  for select to authenticated using (household_id is null or pphh_private.is_member(household_id));
create policy mold_catalog_insert on public.pphh_mold_catalog
  for insert to authenticated with check (household_id is not null and pphh_private.can_write(household_id));
create policy mold_catalog_update on public.pphh_mold_catalog
  for update to authenticated
  using (household_id is not null and pphh_private.can_write(household_id))
  with check (household_id is not null and pphh_private.can_write(household_id));

-- ---------------------------------------------------------------------------
-- Audit log: read only. Rows are written by a security definer trigger.
-- ---------------------------------------------------------------------------

alter table public.pphh_audit_log enable row level security;
create policy audit_log_select on public.pphh_audit_log
  for select to authenticated using (pphh_private.is_member(household_id));

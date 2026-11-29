-- Putt Putt's Hut Hut: Row Level Security
--
-- Model: a user can see rows of households they belong to. Owners and
-- editors can write. Viewers can only read. Nobody can hard delete
-- app data through the API (no DELETE policies), the app soft deletes by
-- setting deleted_at instead. The anon role gets nothing at all.

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies on household_members do not recurse)
-- ---------------------------------------------------------------------------

create or replace function private.is_member(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid()
  );
$$;

create or replace function private.can_write(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid() and m.role in ('owner', 'editor')
  );
$$;

create or replace function private.is_owner(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- Safe text -> uuid cast for storage paths. Returns null instead of erroring.
create or replace function private.try_uuid(t text)
returns uuid language plpgsql immutable set search_path = ''
as $$
begin
  return t::uuid;
exception when others then
  return null;
end;
$$;

grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- Defense in depth: the anon key must never read or write app tables.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- ---------------------------------------------------------------------------
-- Households and membership
-- ---------------------------------------------------------------------------

alter table public.households enable row level security;
create policy households_select on public.households
  for select to authenticated using (private.is_member(id));
create policy households_update on public.households
  for update to authenticated using (private.is_owner(id)) with check (private.is_owner(id));

alter table public.household_members enable row level security;
create policy members_select on public.household_members
  for select to authenticated using (private.is_member(household_id));
create policy members_insert on public.household_members
  for insert to authenticated with check (private.is_owner(household_id));
create policy members_update on public.household_members
  for update to authenticated using (private.is_owner(household_id)) with check (private.is_owner(household_id));
create policy members_delete on public.household_members
  for delete to authenticated using (private.is_owner(household_id));

alter table public.household_settings enable row level security;
create policy settings_select on public.household_settings
  for select to authenticated using (private.is_member(household_id));
create policy settings_update on public.household_settings
  for update to authenticated using (private.can_write(household_id)) with check (private.can_write(household_id));

-- ---------------------------------------------------------------------------
-- Standard household tables: read for members, write for owner/editor,
-- no hard delete.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'locations', 'platforms', 'discs', 'disc_condition_log', 'bags', 'bag_slots',
    'transactions', 'transaction_discs', 'wishlist_items',
    'inventory_audits', 'inventory_audit_items', 'saved_views'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_member(household_id))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (private.can_write(household_id))',
      t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.can_write(household_id)) with check (private.can_write(household_id))',
      t || '_update', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mold catalog: global rows (household_id null) readable by any signed-in
-- user and never writable through the API. Custom molds follow household rules.
-- ---------------------------------------------------------------------------

alter table public.mold_catalog enable row level security;
create policy mold_catalog_select on public.mold_catalog
  for select to authenticated using (household_id is null or private.is_member(household_id));
create policy mold_catalog_insert on public.mold_catalog
  for insert to authenticated with check (household_id is not null and private.can_write(household_id));
create policy mold_catalog_update on public.mold_catalog
  for update to authenticated
  using (household_id is not null and private.can_write(household_id))
  with check (household_id is not null and private.can_write(household_id));

-- ---------------------------------------------------------------------------
-- Audit log: read only. Rows are written by a security definer trigger.
-- ---------------------------------------------------------------------------

alter table public.audit_log enable row level security;
create policy audit_log_select on public.audit_log
  for select to authenticated using (private.is_member(household_id));

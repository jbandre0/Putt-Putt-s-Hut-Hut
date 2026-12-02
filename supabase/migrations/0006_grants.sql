-- Putt Putt's Hut Hut: table privileges for the signed-in role
--
-- Row Level Security decides WHICH rows a person can touch. Postgres first
-- checks whether the role may touch the table at all. Newer Supabase projects
-- no longer grant new tables to the API roles automatically, so without this
-- file every request fails with "permission denied for table pphh_...".
--
-- Safe to run more than once. Only pphh_ tables are touched.
--
-- Each grant matches the policies in 0002 and no more. There is no DELETE on
-- app tables (rows are soft deleted by setting deleted_at), and the audit log
-- is read only. The anon role (not signed in) gets nothing.

-- Families: household, members and settings
grant select, update on public.pphh_households to authenticated;
grant select, insert, update, delete on public.pphh_household_members to authenticated;
grant select, update on public.pphh_household_settings to authenticated;

-- Everything the household owns: read, add, change (never hard delete)
grant select, insert, update on
  public.pphh_locations,
  public.pphh_platforms,
  public.pphh_mold_catalog,
  public.pphh_discs,
  public.pphh_disc_condition_log,
  public.pphh_bags,
  public.pphh_bag_slots,
  public.pphh_transactions,
  public.pphh_transaction_discs,
  public.pphh_wishlist_items,
  public.pphh_inventory_audits,
  public.pphh_inventory_audit_items,
  public.pphh_saved_views
to authenticated;

-- The audit trail is written by triggers only
grant select on public.pphh_audit_log to authenticated;

-- The nightly backup uses the service key. It skips Row Level Security but
-- still needs table privileges (it reads everything and updates the
-- "last backup" date).
do $$
declare
  t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'pphh\_%'
  loop
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;

-- Putt Putt's Hut Hut: core schema
--
-- Conventions
--   * SHARED PROJECT: this Supabase project also hosts other apps. Every
--     table, index, policy and bucket here starts with pphh_ (pphh- for the
--     bucket), and helper functions live in the pphh_private schema, so
--     nothing collides with or touches the other apps.
--   * Every household-owned table has household_id, and child tables use
--     composite foreign keys (household_id, parent_id) so a row can never
--     point at another household's data, even by mistake.
--   * Money is integer cents. Flight numbers are numeric(3,1).
--   * Rows are never hard deleted by the app. deleted_at marks a soft delete
--     (tombstone), which also makes offline sync possible later.
--   * version and updated_at are maintained by triggers (see 0003).
--
-- Run order: 0001_schema, 0002_rls, 0003_triggers, 0004_storage,
-- 0005_refund_credits, 0006_grants.

-- No extensions are created here: gen_random_uuid() is built into Postgres,
-- and the project is shared, so nothing is installed into public.

-- Helper functions live in a schema that is NOT exposed through the API.
create schema if not exists pphh_private;

-- ---------------------------------------------------------------------------
-- Households and membership
-- ---------------------------------------------------------------------------

create table public.pphh_households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.pphh_household_members (
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  role          text not null check (role in ('owner', 'editor', 'viewer')),
  display_name  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index pphh_household_members_user_idx on public.pphh_household_members(user_id);

create table public.pphh_household_settings (
  household_id          uuid primary key references public.pphh_households(id) on delete cascade,
  stale_listing_days    integer not null default 30 check (stale_listing_days between 1 and 365),
  bag_default_slots     integer not null default 20 check (bag_default_slots between 1 and 60),
  summary_card_name     text not null default 'The Rundown',
  welcome_note          text,
  last_backup_at        timestamptz,
  extra                 jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  version               integer not null default 1
);

-- ---------------------------------------------------------------------------
-- Shared columns used below (written out per table for clarity):
--   id uuid, household_id uuid, created_at, updated_at, deleted_at, version
-- ---------------------------------------------------------------------------

create table public.pphh_locations (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  name          text not null check (length(trim(name)) > 0),
  kind          text not null default 'other'
                check (kind in ('shelf', 'bag', 'car', 'storage', 'shipped', 'other')),
  sort_order    integer not null default 0,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  version       integer not null default 1,
  unique (household_id, id)
);
create unique index pphh_locations_name_uniq on public.pphh_locations (household_id, lower(name)) where deleted_at is null;

create table public.pphh_platforms (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references public.pphh_households(id) on delete cascade,
  name             text not null check (length(trim(name)) > 0),
  -- Fee presets only PREFILL a sale. The fee actually charged is stored on
  -- each transaction, so changing a preset never rewrites history.
  fee_bps          integer not null default 0 check (fee_bps between 0 and 10000), -- 1325 = 13.25%
  fee_fixed_cents  integer not null default 0 check (fee_fixed_cents >= 0),
  is_active        boolean not null default true,
  sort_order       integer not null default 0,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  version          integer not null default 1,
  unique (household_id, id)
);

-- Global catalog rows have household_id null and are read-only to users.
-- Household rows are custom molds added by the household.
create table public.pphh_mold_catalog (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid references public.pphh_households(id) on delete cascade,
  manufacturer  text not null,
  mold          text not null,
  type          text not null check (type in ('putter', 'midrange', 'fairway', 'distance', 'other')),
  speed         numeric(3,1) check (speed between 0 and 15),
  glide         numeric(3,1) check (glide between 0 and 7),
  turn          numeric(3,1) check (turn between -6 and 2),
  fade          numeric(3,1) check (fade between -1 and 6),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  version       integer not null default 1
);
create unique index pphh_mold_catalog_uniq on public.pphh_mold_catalog
  (coalesce(household_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(manufacturer), lower(mold))
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Discs
-- ---------------------------------------------------------------------------

create table public.pphh_discs (
  id                    uuid primary key default gen_random_uuid(),
  household_id          uuid not null references public.pphh_households(id) on delete cascade,

  manufacturer          text,
  mold                  text,
  plastic               text,
  weight_g              integer check (weight_g between 100 and 200),
  color                 text,
  color_hex             text check (color_hex is null or color_hex ~ '^#[0-9a-fA-F]{6}$'),
  stamp                 text,
  notes                 text,
  type                  text check (type in ('putter', 'midrange', 'fairway', 'distance', 'other')),

  -- Manufacturer flight numbers (from catalog, can be overridden)
  speed                 numeric(3,1) check (speed between 0 and 15),
  glide                 numeric(3,1) check (glide between 0 and 7),
  turn                  numeric(3,1) check (turn between -6 and 2),
  fade                  numeric(3,1) check (fade between -1 and 6),
  -- How it actually flies for him. Charts prefer these when present.
  personal_speed        numeric(3,1) check (personal_speed between 0 and 15),
  personal_glide        numeric(3,1) check (personal_glide between 0 and 7),
  personal_turn         numeric(3,1) check (personal_turn between -6 and 2),
  personal_fade         numeric(3,1) check (personal_fade between -1 and 6),

  condition             text check (condition in ('new', 'like_new', 'good', 'fair', 'beat_in', 'ruined')),
  condition_acquired    text check (condition_acquired in ('new', 'like_new', 'good', 'fair', 'beat_in', 'ruined')),
  condition_updated_at  timestamptz,
  wear_notes            text,

  intent                text not null default 'keeper' check (intent in ('keeper', 'flip')),
  status                text not null default 'owned'
                        check (status in ('owned', 'listed', 'sold', 'traded', 'gifted', 'lost')),
  location_id           uuid,
  last_verified_at      timestamptz,

  photo_paths           text[] not null default '{}',
  tags                  text[] not null default '{}',
  is_special            boolean not null default false,
  special_notes         text,
  is_draft              boolean not null default false,

  -- Listing (when status = listed)
  list_price_cents      integer check (list_price_cents >= 0),
  listed_at             timestamptz,
  listing_url           text,
  listing_platform_id   uuid,

  -- Manual estimate, always labeled as an estimate in the UI
  estimated_value_cents integer check (estimated_value_cents >= 0),

  -- Provenance. The purchase PRICE lives on the linked buy transaction.
  acquired_on           date,
  acquired_source_type  text check (acquired_source_type in
                        ('retailer', 'tournament', 'individual', 'trade', 'gift', 'other', 'unknown')),
  acquired_source_name  text,
  acquired_new          boolean,
  previous_owner        text,
  acquisition_notes     text,

  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  version               integer not null default 1,

  unique (household_id, id),
  foreign key (household_id, location_id) references public.pphh_locations (household_id, id),
  foreign key (household_id, listing_platform_id) references public.pphh_platforms (household_id, id)
);
create index pphh_discs_household_idx on public.pphh_discs (household_id) where deleted_at is null;
create index pphh_discs_location_idx on public.pphh_discs (location_id);

create table public.pphh_disc_condition_log (
  id                   uuid primary key default gen_random_uuid(),
  household_id         uuid not null references public.pphh_households(id) on delete cascade,
  disc_id              uuid not null,
  logged_on            date not null default current_date,
  condition            text check (condition in ('new', 'like_new', 'good', 'fair', 'beat_in', 'ruined')),
  wear_notes           text,
  flight_change_notes  text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  version              integer not null default 1,
  foreign key (household_id, disc_id) references public.pphh_discs (household_id, id)
);
create index pphh_disc_condition_log_disc_idx on public.pphh_disc_condition_log (disc_id);

-- ---------------------------------------------------------------------------
-- Bags
-- ---------------------------------------------------------------------------

create table public.pphh_bags (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  name          text not null check (length(trim(name)) > 0),
  max_slots     integer not null default 20 check (max_slots between 1 and 60),
  is_active     boolean not null default false,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  version       integer not null default 1,
  unique (household_id, id)
);
-- At most one active bag per household
create unique index pphh_bags_one_active on public.pphh_bags (household_id) where is_active and deleted_at is null;

create table public.pphh_bag_slots (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  bag_id        uuid not null,
  disc_id       uuid not null,
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  version       integer not null default 1,
  foreign key (household_id, bag_id) references public.pphh_bags (household_id, id),
  foreign key (household_id, disc_id) references public.pphh_discs (household_id, id)
);
create unique index pphh_bag_slots_uniq on public.pphh_bag_slots (bag_id, disc_id) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Business
-- ---------------------------------------------------------------------------

create table public.pphh_transactions (
  id                        uuid primary key default gen_random_uuid(),
  household_id              uuid not null references public.pphh_households(id) on delete cascade,
  occurred_on               date not null default current_date,
  type                      text not null check (type in ('buy', 'sell', 'trade', 'refund')),
  -- Always positive. The type decides the direction.
  amount_cents              integer not null default 0 check (amount_cents >= 0),
  fees_cents                integer not null default 0 check (fees_cents >= 0),
  shipping_paid_cents       integer not null default 0 check (shipping_paid_cents >= 0),
  shipping_collected_cents  integer not null default 0 check (shipping_collected_cents >= 0),
  tax_cents                 integer not null default 0 check (tax_cents >= 0),
  other_costs_cents         integer not null default 0 check (other_costs_cents >= 0),
  platform_id               uuid,
  counterparty              text,
  notes                     text,
  reverses_transaction_id   uuid,
  created_by                uuid default auth.uid(),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  deleted_at                timestamptz,
  version                   integer not null default 1,
  unique (household_id, id),
  foreign key (household_id, platform_id) references public.pphh_platforms (household_id, id),
  foreign key (household_id, reverses_transaction_id) references public.pphh_transactions (household_id, id)
);
create index pphh_transactions_household_date_idx on public.pphh_transactions (household_id, occurred_on);

-- One transaction can cover many discs (lots). For trades, direction says
-- which discs went out (treated as sold) and which came in (purchased), and
-- allocated_cents holds each disc's fair value.
create table public.pphh_transaction_discs (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references public.pphh_households(id) on delete cascade,
  transaction_id   uuid not null,
  disc_id          uuid not null,
  direction        text not null check (direction in ('in', 'out')),
  allocated_cents  integer not null default 0 check (allocated_cents >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  version          integer not null default 1,
  foreign key (household_id, transaction_id) references public.pphh_transactions (household_id, id),
  foreign key (household_id, disc_id) references public.pphh_discs (household_id, id)
);
create unique index pphh_transaction_discs_uniq on public.pphh_transaction_discs (transaction_id, disc_id, direction) where deleted_at is null;
create index pphh_transaction_discs_disc_idx on public.pphh_transaction_discs (disc_id);

-- ---------------------------------------------------------------------------
-- Wishlist
-- ---------------------------------------------------------------------------

create table public.pphh_wishlist_items (
  id                        uuid primary key default gen_random_uuid(),
  household_id              uuid not null references public.pphh_households(id) on delete cascade,
  manufacturer              text,
  mold                      text,
  plastic                   text,
  target_price_cents        integer check (target_price_cents >= 0),
  priority                  text not null default 'someday' check (priority in ('hunting', 'someday')),
  status                    text not null default 'wanted' check (status in ('wanted', 'acquired', 'dropped')),
  acquired_disc_id          uuid,
  acquired_transaction_id   uuid,
  notes                     text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  deleted_at                timestamptz,
  version                   integer not null default 1,
  foreign key (household_id, acquired_disc_id) references public.pphh_discs (household_id, id),
  foreign key (household_id, acquired_transaction_id) references public.pphh_transactions (household_id, id)
);

-- ---------------------------------------------------------------------------
-- Inventory audits (reconciliation)
-- ---------------------------------------------------------------------------

create table public.pphh_inventory_audits (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  location_id   uuid,
  bag_id        uuid,
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  version       integer not null default 1,
  unique (household_id, id),
  foreign key (household_id, location_id) references public.pphh_locations (household_id, id),
  foreign key (household_id, bag_id) references public.pphh_bags (household_id, id)
);

create table public.pphh_inventory_audit_items (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null references public.pphh_households(id) on delete cascade,
  audit_id           uuid not null,
  disc_id            uuid not null,
  result             text not null default 'pending'
                     check (result in ('pending', 'verified', 'missing', 'misplaced')),
  found_location_id  uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  version            integer not null default 1,
  foreign key (household_id, audit_id) references public.pphh_inventory_audits (household_id, id),
  foreign key (household_id, disc_id) references public.pphh_discs (household_id, id),
  foreign key (household_id, found_location_id) references public.pphh_locations (household_id, id)
);
create unique index pphh_inventory_audit_items_uniq on public.pphh_inventory_audit_items (audit_id, disc_id) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Saved filter views
-- ---------------------------------------------------------------------------

create table public.pphh_saved_views (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  name          text not null,
  scope         text not null default 'collection',
  filters       jsonb not null default '{}'::jsonb,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  version       integer not null default 1
);

-- ---------------------------------------------------------------------------
-- Audit trail. Written only by triggers (0003). Readable by members.
-- ---------------------------------------------------------------------------

create table public.pphh_audit_log (
  id            bigint generated always as identity primary key,
  household_id  uuid not null references public.pphh_households(id) on delete cascade,
  table_name    text not null,
  row_id        uuid,
  action        text not null check (action in ('insert', 'update', 'soft_delete', 'restore', 'delete')),
  actor         uuid,
  at            timestamptz not null default now(),
  before        jsonb,
  after         jsonb
);
create index pphh_audit_log_row_idx on public.pphh_audit_log (table_name, row_id);
create index pphh_audit_log_household_at_idx on public.pphh_audit_log (household_id, at desc);

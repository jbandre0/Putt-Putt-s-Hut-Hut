-- Minimal stand-ins for the parts of Supabase the migrations depend on, so the
-- RLS tests can run against an embedded Postgres (PGlite) in CI.
-- This file is ONLY for tests. Never run it against the real project.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- Newer Supabase projects do NOT grant new public tables to these roles
-- automatically, so neither do we: every table must be granted explicitly
-- (see migration 0006). Older projects did grant everything by default, which
-- is how a missing grant can go unnoticed.
grant usage on schema public to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id     uuid primary key,
  email  text unique
);

create function auth.uid() returns uuid language sql stable as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ), ''
  )::uuid;
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id                  text primary key,
  name                text not null,
  public              boolean default false,
  file_size_limit     bigint,
  allowed_mime_types  text[]
);

create table storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets(id),
  name       text not null,
  owner      uuid,
  created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant all on storage.objects to authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;

create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)];
$$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

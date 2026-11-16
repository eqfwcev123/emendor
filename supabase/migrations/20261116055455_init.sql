-- Profiles, subscriptions, and captures.
-- Clients may read their own rows. Plan changes and uploads are written with the
-- service role after the request is authenticated in the Next.js app.
-- Row security is enabled but not forced: the signup trigger runs as the table
-- owner and must still insert the profile. API roles do not own these tables
-- and do not bypass row security.

create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to postgres, service_role, supabase_auth_admin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free',
  stripe_customer_id text,
  created_at timestamptz not null default now(),
  constraint profiles_plan_check check (plan in ('free', 'pro'))
);

create unique index profiles_stripe_customer_id_idx
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

create table public.subscriptions (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null,
  price_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

create index subscriptions_user_id_idx on public.subscriptions (user_id);

create table public.captures (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source_url text,
  dom_markdown text,
  ocr_markdown text,
  ready boolean not null default false,
  created_at timestamptz not null default now()
);

create index captures_user_id_created_at_idx
  on public.captures (user_id, created_at desc);

create table public.capture_assets (
  id bigint generated always as identity primary key,
  capture_id text not null references public.captures (id) on delete cascade,
  r2_key text not null,
  width integer not null,
  height integer not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  constraint capture_assets_width_check check (width > 0),
  constraint capture_assets_height_check check (height > 0),
  constraint capture_assets_order_unique unique (capture_id, sort_order)
);

create index capture_assets_capture_id_idx on public.capture_assets (capture_id);

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.captures enable row level security;
alter table public.capture_assets enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.subscriptions from anon, authenticated;
revoke all on table public.captures from anon, authenticated;
revoke all on table public.capture_assets from anon, authenticated;

grant select on table public.profiles to authenticated;
grant select on table public.subscriptions to authenticated;
grant select on table public.captures to authenticated;
grant select on table public.capture_assets to authenticated;

grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.subscriptions to service_role;
grant select, insert, update, delete on table public.captures to service_role;
grant select, insert, update, delete on table public.capture_assets to service_role;

grant usage, select on sequence public.capture_assets_id_seq to service_role;

create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy subscriptions_select_own
  on public.subscriptions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy captures_select_own
  on public.captures
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy capture_assets_select_own
  on public.capture_assets
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.captures
      where captures.id = capture_assets.capture_id
        and captures.user_id = (select auth.uid())
    )
  );

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
grant execute on function private.handle_new_user() to supabase_auth_admin;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

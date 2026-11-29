-- 0001: users, login codes, areas, and the row-level security foundation.
--
-- How RLS works here: the app connects with a privileged role (the table owner),
-- and every request that acts for a user runs inside a transaction that does
--   SET LOCAL ROLE app_user; SELECT set_config('app.user_id', '<uuid>', true);
-- app_user is subject to RLS, and every policy compares user_id with
-- app.current_user_id(). Auth flows (login codes, user lookup by email) run
-- with the privileged role and never accept user input as an id.

create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin;
  end if;
end $$;
grant app_user to current_user;

create schema if not exists app;
grant usage on schema app to app_user;
grant usage on schema public to app_user;

create or replace function app.current_user_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text,
  timezone text not null default 'America/Argentina/Buenos_Aires',
  locale text not null default 'es',
  created_at timestamptz not null default now()
);

create table login_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index login_codes_email_idx on login_codes (email, created_at desc);

create table areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  slug text not null,
  icon text not null,
  sort_order int not null,
  created_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- RLS: users see and change only their own rows.
alter table users enable row level security;
alter table login_codes enable row level security; -- no policy: app_user never touches it
alter table areas enable row level security;

create policy users_self on users to app_user
  using (id = app.current_user_id()) with check (id = app.current_user_id());
create policy areas_owner on areas to app_user
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());

grant select, update on users to app_user;
grant select, insert, update, delete on areas to app_user;

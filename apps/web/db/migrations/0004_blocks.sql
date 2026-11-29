-- 0004: adaptive blocks that agents fill on a topic's page.
create table blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_id uuid not null,
  key text not null check (key ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$'),
  type text not null,
  schema_version int not null default 1,
  title text,
  data jsonb not null,
  sort_order int not null default 0,
  sources text[] not null default '{}',
  verified_at timestamptz,
  written_by_token_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (topic_id, key),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete cascade
);

alter table blocks enable row level security;
create policy blocks_owner on blocks to app_user
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());
grant select, insert, update, delete on blocks to app_user;

-- 0003: agent tokens, change proposals, idempotency keys and rate limit windows.

create table agent_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  token_prefix text not null,
  token_hash text not null unique,
  scopes text[] not null default '{}',
  autonomy text not null default 'propose' check (autonomy in ('direct', 'propose')),
  writes_per_minute int not null default 60 check (writes_per_minute between 1 and 1000),
  last_used_at timestamptz,
  request_count bigint not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table change_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  token_id uuid not null,
  operation text not null,
  payload jsonb not null,
  summary text not null,
  reason text,
  source_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'failed')),
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (token_id, user_id) references agent_tokens (id, user_id) on delete cascade
);
create index proposals_user_status_idx on change_proposals (user_id, status, created_at desc);

-- Accessed only with the privileged connection, before the user is known.
create table idempotency_keys (
  token_id uuid not null references agent_tokens (id) on delete cascade,
  key text not null check (length(key) between 1 and 200),
  request_hash text not null,
  status_code int not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (token_id, key)
);

create table rate_windows (
  token_id uuid not null references agent_tokens (id) on delete cascade,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (token_id, window_start)
);

alter table agent_tokens enable row level security;
alter table change_proposals enable row level security;
alter table idempotency_keys enable row level security; -- no policy: privileged only
alter table rate_windows enable row level security; -- no policy: privileged only

create policy agent_tokens_owner on agent_tokens to app_user
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());
create policy change_proposals_owner on change_proposals to app_user
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());

grant select, insert, update, delete on agent_tokens, change_proposals to app_user;

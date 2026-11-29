-- 0006: monthly metrics written by agents (finance summaries and similar).

create table metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  topic_id uuid,
  key text not null check (key ~ '^[a-z][a-z0-9_.]{0,59}$'),
  label text not null check (length(label) between 1 and 80),
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  value numeric not null,
  unit text not null default 'ARS',
  breakdown jsonb not null default '[]',
  note text,
  written_by_token_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, key, period),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete set null (topic_id)
);
create index metrics_user_key_idx on metrics (user_id, key, period desc);

alter table metrics enable row level security;
create policy metrics_owner on metrics to app_user
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());
grant select, insert, update, delete on metrics to app_user;

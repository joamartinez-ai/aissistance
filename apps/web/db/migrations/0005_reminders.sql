-- 0005: reminders, deliveries, notification preferences, Telegram linking and calendar feed.

alter table users
  add column notify_channels text[] not null default '{email}',
  add column default_lead_days int[] not null default '{7,1}',
  add column notify_hour int not null default 9 check (notify_hour between 0 and 23),
  add column telegram_chat_id text,
  add column calendar_token_hash text unique;

alter table tasks add constraint tasks_id_user_key unique (id, user_id);

-- A reminder fires a number of days before its target's due date (lead_days), or at a fixed
-- moment (remind_at). Topics and tasks with a due date and no reminders of their own use the
-- user's default lead days.
create table reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  topic_id uuid,
  task_id uuid,
  lead_days int check (lead_days between 0 and 365),
  remind_at timestamptz,
  channels text[],
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  check ((topic_id is null) <> (task_id is null)),
  check ((lead_days is null) <> (remind_at is null)),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete cascade,
  foreign key (task_id, user_id) references tasks (id, user_id) on delete cascade
);
create index reminders_topic_idx on reminders (topic_id);
create index reminders_task_idx on reminders (task_id);

-- One row per reminder occurrence and channel: the unique key makes sending idempotent.
create table reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  dedupe_key text not null,
  channel text not null,
  target_type text not null check (target_type in ('topic', 'task')),
  target_id uuid not null,
  topic_id uuid,
  due_at timestamptz,
  fire_at timestamptz not null,
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key, channel)
);
create index deliveries_pending_idx on reminder_deliveries (status, next_attempt_at)
  where status <> 'sent';

-- Accessed only with the privileged connection (Telegram webhook, before the user is known).
create table telegram_link_codes (
  code_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null
);

alter table reminders enable row level security;
alter table reminder_deliveries enable row level security;
alter table telegram_link_codes enable row level security; -- no policy: privileged only

create policy reminders_owner on reminders to app_user
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());
create policy deliveries_owner on reminder_deliveries to app_user
  using (user_id = app.current_user_id());

grant select, insert, update, delete on reminders to app_user;
grant select on reminder_deliveries to app_user;

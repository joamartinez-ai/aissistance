-- 0002: topics, tasks, entries, reference data and the activity log.
-- Child tables carry user_id and a composite foreign key (topic_id, user_id) so a row can
-- never point at another user's topic, and every RLS policy stays a simple user_id check.

create table topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  area_id uuid not null references areas (id) on delete restrict,
  title text not null check (length(title) between 1 and 200),
  notes text,
  status text not null default 'active' check (status in ('active', 'paused', 'done', 'archived')),
  tags text[] not null default '{}',
  recurrence_rule text,
  recurrence_anchor text not null default 'completion' check (recurrence_anchor in ('completion', 'schedule')),
  next_due_at timestamptz,
  last_done_at timestamptz,
  playbook_slug text,
  attributes jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index topics_user_due_idx on topics (user_id, next_due_at);
create index topics_area_idx on topics (area_id);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_id uuid not null,
  title text not null check (length(title) between 1 and 300),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'waiting', 'done', 'cancelled')),
  due_at timestamptz,
  assignee text not null default 'user' check (assignee in ('user', 'agent')),
  sort_order int not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete cascade
);
create index tasks_topic_idx on tasks (topic_id, sort_order);

create table entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_id uuid not null,
  kind text not null default 'note' check (length(kind) between 1 and 60),
  occurred_at timestamptz not null default now(),
  summary text not null check (length(summary) between 1 and 2000),
  data jsonb not null default '{}',
  links jsonb not null default '[]',
  completes_cycle boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete cascade
);
create index entries_topic_idx on entries (topic_id, occurred_at desc);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  kind text not null default 'provider',
  specialty text,
  address text,
  phone text,
  email text,
  url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table topic_contacts (
  user_id uuid not null,
  topic_id uuid not null,
  contact_id uuid not null,
  primary key (topic_id, contact_id),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete cascade,
  foreign key (contact_id, user_id) references contacts (id, user_id) on delete cascade
);

create table account_refs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  provider text not null check (length(provider) between 1 and 200),
  username_hint text,
  url text,
  status text not null default 'exists' check (status in ('exists', 'needed', 'pending')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_id uuid not null,
  title text not null check (length(title) between 1 and 200),
  url text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (topic_id, user_id) references topics (id, user_id) on delete cascade
);

-- Append-only audit trail: who changed what, when and why.
create table activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  actor_type text not null check (actor_type in ('user', 'agent', 'system')),
  actor_token_id uuid,
  actor_label text not null,
  action text not null,
  target_type text not null,
  target_id uuid,
  topic_id uuid,
  diff jsonb not null default '{}',
  reason text,
  source_url text,
  created_at timestamptz not null default now()
);
create index activity_topic_idx on activity_log (topic_id, created_at desc);
create index activity_user_idx on activity_log (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['topics', 'tasks', 'entries', 'contacts', 'topic_contacts', 'account_refs', 'documents', 'activity_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I to app_user using (user_id = app.current_user_id()) with check (user_id = app.current_user_id())',
      t || '_owner', t);
  end loop;
end $$;

grant select, insert, update, delete on topics, tasks, entries, contacts, topic_contacts, account_refs, documents to app_user;
grant select, insert on activity_log to app_user;

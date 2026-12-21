-- Momentum schema. Paste this whole file into Supabase -> SQL Editor -> Run.
-- Every row belongs to the signed-in user; Row Level Security makes sure
-- nobody else can read or change your data.

create table if not exists public.habits (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  icon        text not null default '✅',
  color       text not null default '#257de0',
  days        smallint[] not null default '{0,1,2,3,4,5,6}',
  created_on  date not null default current_date,
  archived    boolean not null default false,
  sort_order  integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists public.habit_logs (
  habit_id  uuid not null references public.habits on delete cascade,
  day       date not null,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (habit_id, day)
);

create table if not exists public.tasks (
  id              uuid primary key,
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  title           text not null,
  day             date not null,
  time            time,
  done            boolean not null default false,
  kind            text not null default 'task' check (kind in ('task', 'event')),
  priority        text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  notes           text not null default '',
  remind_minutes  integer,
  updated_at      timestamptz not null default now()
);

create index if not exists tasks_user_day on public.tasks (user_id, day);
create index if not exists logs_user_day on public.habit_logs (user_id, day);

alter table public.habits     enable row level security;
alter table public.habit_logs enable row level security;
alter table public.tasks      enable row level security;

drop policy if exists "own habits" on public.habits;
drop policy if exists "own logs"   on public.habit_logs;
drop policy if exists "own tasks"  on public.tasks;
create policy "own habits" on public.habits     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own logs"   on public.habit_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own tasks"  on public.tasks      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Signed-in users may use the tables (row security above still limits them to their own rows).
-- Newer Supabase projects don't grant this automatically.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.habits, public.habit_logs, public.tasks to authenticated;

-- Live sync: tell the app instantly when something changes on another device.
do $$ begin
  alter publication supabase_realtime add table public.habits, public.habit_logs, public.tasks;
exception when duplicate_object then null; end $$;

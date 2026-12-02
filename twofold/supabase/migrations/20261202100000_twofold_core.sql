-- TwoFold, milestone 1: households, partners and invitations, shared tasks, shopping lists, reminders, saved notes,
-- the Brain (original captures and every AI-proposed action), activity history, in-app notifications and AI usage.
--
-- Privacy model: every household-owned row carries household_id and is readable and writable only by members of
-- that household (Row Level Security, checked by the database on every request, including Realtime). Membership is
-- only ever created by security-definer functions (create_household, accept_invitation), never by a client insert, so
-- guessing or forging a household id gets you nothing. Invitation tokens are random, stored only as a SHA-256 hash,
-- expire after 7 days and work once.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ── Helpers ──────────────────────────────────────────────────────────────────────────────────────

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Ownership columns never change after insert (a member can't rewrite who created a row or move it elsewhere).
create or replace function public.keep_ownership()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.household_id := old.household_id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;

-- ── Profiles and households ──────────────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 40), ''))
  on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid references auth.users (id) on delete set null,
  max_members smallint not null default 2 check (max_members between 1 and 12),
  timezone text not null default 'America/Chicago' check (char_length(timezone) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger households_touch before update on public.households for each row execute function public.touch_updated_at();

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'partner' check (role in ('owner', 'partner', 'member')),
  display_name text not null check (char_length(display_name) between 1 and 40),
  ink text not null default 'fern' check (ink in ('fern', 'walnut', 'slate', 'rose')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user on public.household_members (user_id);

-- Security definer so policies can call it without recursing into household_members' own policy.
create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.household_members m where m.household_id = hid and m.user_id = auth.uid());
$$;

create or replace function public.is_household_owner(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.households h where h.id = hid and h.owner_id = auth.uid());
$$;

-- People in the household who don't have an account (children, a parent who lives with you, a pet).
create table public.household_people (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null default 'child' check (kind in ('child', 'adult', 'pet')),
  birthdate date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index household_people_household on public.household_people (household_id);
create trigger household_people_touch before update on public.household_people for each row execute function public.touch_updated_at();
create trigger household_people_keep before update on public.household_people for each row execute function public.keep_ownership();

create table public.household_preferences (
  household_id uuid primary key references public.households (id) on delete cascade,
  auto_organize_low_risk boolean not null default false,
  ai_uses_household_context boolean not null default true,
  briefing text not null default 'daily' check (briefing in ('off', 'daily', 'weekly', 'daily_weekly')),
  updated_at timestamptz not null default now()
);
create trigger household_preferences_touch before update on public.household_preferences for each row execute function public.touch_updated_at();

create table public.household_member_preferences (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  notify jsonb not null default '{"reminders": true, "assigned": true, "partner_activity": false, "briefing": true}'::jsonb,
  channels jsonb not null default '{"in_app": true, "push": false, "email": false}'::jsonb,
  quiet_start time default '21:30',
  quiet_end time default '07:00',
  updated_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create trigger household_member_preferences_touch before update on public.household_member_preferences for each row execute function public.touch_updated_at();

create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index household_invitations_household on public.household_invitations (household_id);

-- ── Shared work: tasks, shopping, reminders, notes ───────────────────────────────────────────────

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text check (char_length(notes) <= 4000),
  category text not null default 'household'
    check (category in ('kids', 'cleaning', 'shopping', 'errands', 'household', 'financial', 'administrative', 'personal', 'other')),
  assignee_id uuid references auth.users (id) on delete set null,
  due_date date,
  due_time time,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  recurrence jsonb check (recurrence is null or (recurrence ->> 'freq') in ('daily', 'weekly', 'monthly', 'yearly')),
  status text not null default 'open' check (status in ('open', 'done')),
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  related_person text check (char_length(related_person) <= 40),
  estimated_cost numeric(10, 2) check (estimated_cost is null or estimated_cost >= 0),
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index tasks_household_open on public.tasks (household_id, status, due_date) where deleted_at is null;
create trigger tasks_touch before update on public.tasks for each row execute function public.touch_updated_at();
create trigger tasks_keep before update on public.tasks for each row execute function public.keep_ownership();

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index task_comments_task on public.task_comments (task_id);
create trigger task_comments_touch before update on public.task_comments for each row execute function public.touch_updated_at();
create trigger task_comments_keep before update on public.task_comments for each row execute function public.keep_ownership();

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null default 'other' check (kind in ('groceries', 'household', 'kids', 'other')),
  position smallint not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, household_id)
);
create index shopping_lists_household on public.shopping_lists (household_id);
create trigger shopping_lists_touch before update on public.shopping_lists for each row execute function public.touch_updated_at();
create trigger shopping_lists_keep before update on public.shopping_lists for each row execute function public.keep_ownership();

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  list_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  quantity text check (char_length(quantity) <= 40),
  aisle text not null default 'other'
    check (aisle in ('produce', 'dairy', 'bakery', 'meat', 'pantry', 'frozen', 'drinks', 'baby', 'household', 'personal', 'pets', 'other')),
  notes text check (char_length(notes) <= 500),
  assignee_id uuid references auth.users (id) on delete set null,
  purchased boolean not null default false,
  purchased_at timestamptz,
  purchased_by uuid references auth.users (id) on delete set null,
  recurring boolean not null default false,
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- The list must belong to the same household (no planting items in someone else's list).
  foreign key (list_id, household_id) references public.shopping_lists (id, household_id) on delete cascade
);
create index shopping_items_list on public.shopping_items (list_id) where deleted_at is null;
create index shopping_items_household on public.shopping_items (household_id);
create trigger shopping_items_touch before update on public.shopping_items for each row execute function public.touch_updated_at();
create trigger shopping_items_keep before update on public.shopping_items for each row execute function public.keep_ownership();

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text check (char_length(notes) <= 2000),
  kind text not null default 'general' check (kind in ('general', 'birthday', 'anniversary', 'appointment', 'bill', 'deadline', 'event')),
  remind_on date not null,
  remind_time time,
  recurrence jsonb check (recurrence is null or (recurrence ->> 'freq') in ('daily', 'weekly', 'monthly', 'yearly')),
  for_user_id uuid references auth.users (id) on delete set null,
  done boolean not null default false,
  done_at timestamptz,
  related_person text check (char_length(related_person) <= 40),
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index reminders_household_upcoming on public.reminders (household_id, remind_on) where deleted_at is null and not done;
create trigger reminders_touch before update on public.reminders for each row execute function public.touch_updated_at();
create trigger reminders_keep before update on public.reminders for each row execute function public.keep_ownership();

-- Things the Brain recognized that don't have their own module yet (date ideas, goals, projects, references...).
-- Private notes are visible only to the person who wrote them.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null default 'note' check (kind in (
    'note', 'reference', 'appointment', 'event', 'project', 'maintenance', 'bill',
    'birthday', 'anniversary', 'date_idea', 'goal', 'family_activity', 'bucket'
  )),
  title text not null check (char_length(title) between 1 and 200),
  body text check (char_length(body) <= 4000),
  on_date date,
  is_private boolean not null default false,
  status text not null default 'open' check (status in ('open', 'done')),
  related_person text check (char_length(related_person) <= 40),
  estimated_cost numeric(10, 2) check (estimated_cost is null or estimated_cost >= 0),
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index notes_household on public.notes (household_id, kind) where deleted_at is null;
create trigger notes_touch before update on public.notes for each row execute function public.touch_updated_at();
create trigger notes_keep before update on public.notes for each row execute function public.keep_ownership();

-- Assignees must be members of the same household.
create or replace function public.check_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := (to_jsonb(new) ->> case tg_table_name when 'reminders' then 'for_user_id' else 'assignee_id' end)::uuid;
begin
  if who is not null and not exists (
    select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = who
  ) then
    raise exception 'assignee is not a member of this household' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger tasks_assignee before insert or update of assignee_id on public.tasks for each row execute function public.check_assignee();
create trigger shopping_items_assignee before insert or update of assignee_id on public.shopping_items for each row execute function public.check_assignee();
create trigger reminders_assignee before insert or update of for_user_id on public.reminders for each row execute function public.check_assignee();

-- ── The Brain: original input, AI interpretation, and every proposed action ──────────────────────

create table public.brain_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  input text not null check (char_length(input) between 1 and 2000),
  interpretation jsonb not null default '{}'::jsonb,
  provider text not null default 'local' check (char_length(provider) <= 40),
  model text check (char_length(model) <= 80),
  status text not null default 'review' check (status in ('review', 'applied', 'partial', 'dismissed')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index brain_entries_household on public.brain_entries (household_id, created_at desc);
create trigger brain_entries_touch before update on public.brain_entries for each row execute function public.touch_updated_at();
create trigger brain_entries_keep before update on public.brain_entries for each row execute function public.keep_ownership();

create table public.ai_actions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  entry_id uuid not null references public.brain_entries (id) on delete cascade,
  item_type text not null check (char_length(item_type) <= 40),
  destination text not null check (destination in ('tasks', 'shopping_items', 'reminders', 'notes')),
  proposal jsonb not null,
  risk text not null default 'low' check (risk in ('low', 'confirm')),
  status text not null default 'proposed' check (status in ('proposed', 'applied', 'dismissed', 'undone')),
  target_id uuid,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_actions_entry on public.ai_actions (entry_id);
create trigger ai_actions_touch before update on public.ai_actions for each row execute function public.touch_updated_at();
create trigger ai_actions_keep before update on public.ai_actions for each row execute function public.keep_ownership();

-- ── Activity history and notifications (written only by triggers) ────────────────────────────────

create table public.activity_log (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  verb text not null check (verb in ('added', 'updated', 'completed', 'reopened', 'removed', 'restored', 'joined', 'left')),
  entity text not null check (char_length(entity) <= 40),
  entity_id uuid,
  summary text not null check (char_length(summary) <= 240),
  created_at timestamptz not null default now()
);
create index activity_log_household on public.activity_log (household_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('assigned', 'joined', 'reminder', 'briefing', 'partner_activity', 'system')),
  title text not null check (char_length(title) <= 160),
  body text check (char_length(body) <= 500),
  link text check (char_length(link) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

create or replace function public.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  label text;
  verb text;
  done_before boolean;
  done_after boolean;
  entity text := tg_table_name;
begin
  if coalesce((to_jsonb(new) ->> 'is_private')::boolean, false) then
    return new; -- private notes leave no trace in shared history
  end if;
  label := left(coalesce(to_jsonb(new) ->> 'title', to_jsonb(new) ->> 'name', ''), 200);
  if tg_op = 'INSERT' then
    verb := 'added';
  else
    done_before := coalesce((to_jsonb(old) ->> 'status') = 'done', (to_jsonb(old) ->> 'purchased')::boolean, (to_jsonb(old) ->> 'done')::boolean, false);
    done_after := coalesce((to_jsonb(new) ->> 'status') = 'done', (to_jsonb(new) ->> 'purchased')::boolean, (to_jsonb(new) ->> 'done')::boolean, false);
    if old.deleted_at is null and new.deleted_at is not null then verb := 'removed';
    elsif old.deleted_at is not null and new.deleted_at is null then verb := 'restored';
    elsif not done_before and done_after then verb := 'completed';
    elsif done_before and not done_after then verb := 'reopened';
    elsif (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then return new;
    else verb := 'updated';
    end if;
  end if;
  insert into public.activity_log (household_id, actor_id, verb, entity, entity_id, summary)
  values (new.household_id, auth.uid(), verb, entity, new.id, label);
  return new;
end;
$$;

create trigger tasks_activity after insert or update on public.tasks for each row execute function public.log_activity();
create trigger shopping_items_activity after insert or update on public.shopping_items for each row execute function public.log_activity();
create trigger reminders_activity after insert or update on public.reminders for each row execute function public.log_activity();
create trigger notes_activity after insert or update on public.notes for each row execute function public.log_activity();

-- Tell a partner when something is handed to them (never for things you assign yourself).
create or replace function public.notify_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_name text;
begin
  if new.assignee_id is null or new.assignee_id = auth.uid() or auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' and old.assignee_id is not distinct from new.assignee_id then return new; end if;
  select display_name into actor_name from public.household_members where household_id = new.household_id and user_id = auth.uid();
  insert into public.notifications (household_id, user_id, kind, title, link)
  values (new.household_id, new.assignee_id, 'assigned', coalesce(actor_name, 'Your partner') || ' handed you: ' || left(new.title, 120), '/our-home');
  return new;
end;
$$;
create trigger tasks_notify_assignment after insert or update of assignee_id on public.tasks for each row execute function public.notify_assignment();

-- ── AI usage (counted per household; logs are server-only) ───────────────────────────────────────

create table public.usage_tracking (
  household_id uuid not null references public.households (id) on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  ai_requests integer not null default 0 check (ai_requests >= 0),
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (household_id, period)
);

create table public.ai_request_log (
  id bigint generated always as identity primary key,
  household_id uuid references public.households (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  purpose text not null check (char_length(purpose) <= 40),
  provider text not null check (char_length(provider) <= 40),
  model text check (char_length(model) <= 80),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  latency_ms integer,
  outcome text not null check (outcome in ('ok', 'fallback', 'error', 'limited')),
  created_at timestamptz not null default now()
);
create index ai_request_log_created on public.ai_request_log (created_at desc);

-- Reserve one AI request against the household's monthly allowance. Returns whether it's allowed.
create or replace function public.consume_ai_request(hid uuid, quota integer)
returns table (allowed boolean, used integer, monthly_quota integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  p text := to_char(now() at time zone 'utc', 'YYYY-MM');
  n integer;
begin
  if auth.uid() is null or not public.is_household_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  insert into public.usage_tracking (household_id, period) values (hid, p) on conflict do nothing;
  select u.ai_requests into n from public.usage_tracking u where u.household_id = hid and u.period = p for update;
  if n >= quota then
    return query select false, n, quota;
    return;
  end if;
  update public.usage_tracking set ai_requests = ai_requests + 1, updated_at = now() where household_id = hid and period = p;
  return query select true, n + 1, quota;
end;
$$;

create or replace function public.record_ai_usage(
  hid uuid, p_purpose text, p_provider text, p_model text, p_input_tokens integer, p_output_tokens integer,
  p_cost_usd numeric, p_latency_ms integer, p_outcome text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p text := to_char(now() at time zone 'utc', 'YYYY-MM');
begin
  if auth.uid() is null or not public.is_household_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  insert into public.ai_request_log (household_id, user_id, purpose, provider, model, input_tokens, output_tokens, cost_usd, latency_ms, outcome)
  values (hid, auth.uid(), left(p_purpose, 40), left(p_provider, 40), left(p_model, 80), greatest(p_input_tokens, 0),
          greatest(p_output_tokens, 0), greatest(p_cost_usd, 0), p_latency_ms, p_outcome);
  insert into public.usage_tracking (household_id, period) values (hid, p) on conflict do nothing;
  update public.usage_tracking u
     set input_tokens = u.input_tokens + greatest(p_input_tokens, 0),
         output_tokens = u.output_tokens + greatest(p_output_tokens, 0),
         cost_usd = u.cost_usd + greatest(p_cost_usd, 0),
         updated_at = now()
   where u.household_id = hid and u.period = p;
end;
$$;

-- ── Household lifecycle functions ────────────────────────────────────────────────────────────────

create or replace function public.create_household(household_name text, my_name text, tz text default 'America/Chicago')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if exists (select 1 from public.household_members where user_id = me) then
    raise exception 'you already belong to a household' using errcode = '23505';
  end if;
  insert into public.households (name, owner_id, timezone)
  values (left(trim(household_name), 60), me, coalesce(nullif(left(tz, 64), ''), 'America/Chicago'))
  returning id into hid;
  insert into public.household_members (household_id, user_id, role, display_name, ink)
  values (hid, me, 'owner', left(trim(my_name), 40), 'fern');
  insert into public.household_preferences (household_id) values (hid);
  insert into public.household_member_preferences (household_id, user_id) values (hid, me);
  insert into public.shopping_lists (household_id, name, kind, position, created_by) values
    (hid, 'Groceries', 'groceries', 0, me),
    (hid, 'Household', 'household', 1, me),
    (hid, 'Kids', 'kids', 2, me),
    (hid, 'Other', 'other', 3, me);
  update public.profiles set display_name = left(trim(my_name), 40) where id = me;
  return hid;
end;
$$;

-- Returns the plain token exactly once; only its hash is stored.
create or replace function public.create_invitation(hid uuid, invite_email text default null)
returns table (token text, invitation_id uuid, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw text := encode(extensions.gen_random_bytes(24), 'hex');
  inv public.household_invitations;
begin
  if auth.uid() is null or not public.is_household_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if (select count(*) from public.household_members where household_id = hid) >= (select max_members from public.households where id = hid) then
    raise exception 'this household is full' using errcode = '23514';
  end if;
  -- One open invitation at a time: older ones stop working.
  update public.household_invitations set revoked_at = now()
   where household_id = hid and accepted_at is null and revoked_at is null;
  insert into public.household_invitations (household_id, email, token_hash, invited_by)
  values (hid, nullif(lower(trim(invite_email)), ''), encode(extensions.digest(raw, 'sha256'), 'hex'), auth.uid())
  returning * into inv;
  return query select raw, inv.id, inv.expires_at;
end;
$$;

-- What an invitee may see before joining: who invited them and to which household. Nothing else.
create or replace function public.invitation_preview(invite_token text)
returns table (household_name text, invited_by_name text, status text, email_hint text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  inv public.household_invitations;
begin
  select * into inv from public.household_invitations
   where token_hash = encode(extensions.digest(coalesce(invite_token, ''), 'sha256'), 'hex');
  if not found then
    return query select null::text, null::text, 'invalid'::text, null::text;
    return;
  end if;
  return query
    select h.name,
           (select m.display_name from public.household_members m where m.household_id = inv.household_id and m.user_id = inv.invited_by),
           case
             when inv.accepted_at is not null then 'used'
             when inv.revoked_at is not null then 'revoked'
             when inv.expires_at < now() then 'expired'
             else 'open'
           end,
           case when inv.email is null then null else left(inv.email, 2) || '•••@' || split_part(inv.email, '@', 2) end
      from public.households h where h.id = inv.household_id;
end;
$$;

create or replace function public.accept_invitation(invite_token text, my_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.household_invitations;
  me uuid := auth.uid();
  my_email text;
  used_inks text[];
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into inv from public.household_invitations
   where token_hash = encode(extensions.digest(coalesce(invite_token, ''), 'sha256'), 'hex')
   for update;
  if not found or inv.revoked_at is not null or inv.accepted_at is not null or inv.expires_at < now() then
    raise exception 'this invitation is no longer valid' using errcode = '22023';
  end if;
  if exists (select 1 from public.household_members where household_id = inv.household_id and user_id = me) then
    return inv.household_id;
  end if;
  if exists (select 1 from public.household_members where user_id = me) then
    raise exception 'you already belong to a household' using errcode = '23505';
  end if;
  if inv.email is not null then
    select lower(email) into my_email from auth.users where id = me;
    if my_email is distinct from inv.email then
      raise exception 'this invitation was sent to a different email address' using errcode = '42501';
    end if;
  end if;
  if (select count(*) from public.household_members where household_id = inv.household_id) >= (select max_members from public.households where id = inv.household_id) then
    raise exception 'this household is full' using errcode = '23514';
  end if;
  select array_agg(ink) into used_inks from public.household_members where household_id = inv.household_id;
  insert into public.household_members (household_id, user_id, role, display_name, ink)
  values (
    inv.household_id, me, 'partner', left(trim(my_name), 40),
    (select i from unnest(array['walnut', 'slate', 'rose', 'fern']) i where not (i = any (coalesce(used_inks, '{}'))) limit 1)
  );
  insert into public.household_member_preferences (household_id, user_id) values (inv.household_id, me) on conflict do nothing;
  update public.household_invitations set accepted_at = now(), accepted_by = me where id = inv.id;
  update public.profiles set display_name = left(trim(my_name), 40) where id = me;
  insert into public.activity_log (household_id, actor_id, verb, entity, entity_id, summary)
  values (inv.household_id, me, 'joined', 'household_members', me, left(trim(my_name), 40) || ' joined the household');
  if inv.invited_by is not null then
    insert into public.notifications (household_id, user_id, kind, title, link)
    values (inv.household_id, inv.invited_by, 'joined', left(trim(my_name), 40) || ' joined your household', '/home');
  end if;
  return inv.household_id;
end;
$$;

create or replace function public.transfer_ownership(hid uuid, new_owner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_household_owner(hid) then raise exception 'only the owner can do that' using errcode = '42501'; end if;
  if not exists (select 1 from public.household_members where household_id = hid and user_id = new_owner) then
    raise exception 'that person is not in this household' using errcode = '22023';
  end if;
  update public.households set owner_id = new_owner where id = hid;
  update public.household_members set role = 'partner' where household_id = hid and user_id = auth.uid();
  update public.household_members set role = 'owner' where household_id = hid and user_id = new_owner;
end;
$$;

create or replace function public.remove_member(hid uuid, member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_household_owner(hid) then raise exception 'only the owner can do that' using errcode = '42501'; end if;
  if member = auth.uid() then raise exception 'use leave_household to leave' using errcode = '22023'; end if;
  delete from public.notes where household_id = hid and created_by = member and is_private;
  delete from public.household_members where household_id = hid and user_id = member;
  insert into public.activity_log (household_id, actor_id, verb, entity, entity_id, summary)
  values (hid, auth.uid(), 'left', 'household_members', member, 'A partner was removed from the household');
end;
$$;

-- Leave a household. The owner hands over to the longest-standing member; the last one out deletes it.
create or replace function public.leave_household(hid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  heir uuid;
begin
  if me is null or not public.is_household_member(hid) then raise exception 'not a member of this household' using errcode = '42501'; end if;
  select user_id into heir from public.household_members where household_id = hid and user_id <> me order by joined_at limit 1;
  if heir is null then
    delete from public.households where id = hid;
    return;
  end if;
  if public.is_household_owner(hid) then
    update public.households set owner_id = heir where id = hid;
    update public.household_members set role = 'owner' where household_id = hid and user_id = heir;
  end if;
  delete from public.notes where household_id = hid and created_by = me and is_private;
  delete from public.household_members where household_id = hid and user_id = me;
  insert into public.activity_log (household_id, actor_id, verb, entity, entity_id, summary)
  values (hid, null, 'left', 'household_members', me, 'A partner left the household');
end;
$$;

create or replace function public.delete_household(hid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_household_owner(hid) then raise exception 'only the owner can do that' using errcode = '42501'; end if;
  delete from public.households where id = hid;
end;
$$;

-- Deletes the signed-in account. Shared household records stay with the partner (author shows as "former member");
-- private notes, preferences and notifications go with the account.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  hid uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  for hid in select household_id from public.household_members where user_id = me loop
    perform public.leave_household(hid);
  end loop;
  delete from auth.users where id = me;
end;
$$;

-- ── Row Level Security ───────────────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_people enable row level security;
alter table public.household_preferences enable row level security;
alter table public.household_member_preferences enable row level security;
alter table public.household_invitations enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;
alter table public.reminders enable row level security;
alter table public.notes enable row level security;
alter table public.brain_entries enable row level security;
alter table public.ai_actions enable row level security;
alter table public.activity_log enable row level security;
alter table public.notifications enable row level security;
alter table public.usage_tracking enable row level security;
alter table public.ai_request_log enable row level security;

-- Profiles: yourself, and the people you share a household with.
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from public.household_members a join public.household_members b on a.household_id = b.household_id
     where a.user_id = auth.uid() and b.user_id = profiles.id
  )
);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy households_select on public.households for select to authenticated using (public.is_household_member(id));
create policy households_update on public.households for update to authenticated
  using (public.is_household_member(id)) with check (public.is_household_member(id));

create policy members_select on public.household_members for select to authenticated using (public.is_household_member(household_id));
-- You can change your own name and ink, nothing else (role changes go through transfer_ownership).
create policy members_update_self on public.household_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy invitations_select on public.household_invitations for select to authenticated using (public.is_household_member(household_id));
create policy invitations_revoke on public.household_invitations for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));

create policy household_preferences_rw on public.household_preferences for all to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));

create policy member_preferences_rw on public.household_member_preferences for all to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id))
  with check (user_id = auth.uid() and public.is_household_member(household_id));

-- Shared household tables: members read and write; new rows must be authored by you.
do $$
declare
  t text;
begin
  foreach t in array array['household_people', 'tasks', 'task_comments', 'shopping_lists', 'shopping_items', 'reminders', 'brain_entries', 'ai_actions'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_household_member(household_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_household_member(household_id) and created_by = auth.uid())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id))', t || '_update', t);
  end loop;
end;
$$;

-- Notes: same, except private notes are only visible to (and editable by) their author.
create policy notes_select on public.notes for select to authenticated
  using (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()));
create policy notes_insert on public.notes for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = auth.uid());
create policy notes_update on public.notes for update to authenticated
  using (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()));

create policy activity_select on public.activity_log for select to authenticated using (public.is_household_member(household_id));

create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy usage_select on public.usage_tracking for select to authenticated using (public.is_household_member(household_id));
-- ai_request_log: no policies, so no client can read or write it (server functions only).

-- Anonymous visitors get nothing from any table; functions decide what they can call.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.invitation_preview(text) to anon, authenticated;
grant execute on function
  public.is_household_member(uuid), public.is_household_owner(uuid),
  public.create_household(text, text, text), public.create_invitation(uuid, text), public.accept_invitation(text, text),
  public.transfer_ownership(uuid, uuid), public.remove_member(uuid, uuid), public.leave_household(uuid),
  public.delete_household(uuid), public.delete_my_account(),
  public.consume_ai_request(uuid, integer), public.record_ai_usage(uuid, text, text, text, integer, integer, numeric, integer, text)
  to authenticated;
-- Usage counters and logs can't be written directly.
revoke insert, update, delete on public.usage_tracking, public.ai_request_log, public.activity_log, public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
-- Column-level limits: members can rename the household and themselves, but never change ownership, size or roles.
revoke update on public.households, public.household_members, public.household_invitations from authenticated;
grant update (name, timezone) on public.households to authenticated;
grant update (display_name, ink) on public.household_members to authenticated;
grant update (revoked_at) on public.household_invitations to authenticated;

-- ── Realtime: partners see each other's changes immediately (RLS still applies) ──────────────────

alter publication supabase_realtime add table
  public.households, public.household_members, public.household_people, public.household_preferences,
  public.tasks, public.task_comments, public.shopping_lists, public.shopping_items, public.reminders, public.notes,
  public.brain_entries, public.ai_actions, public.activity_log, public.notifications;

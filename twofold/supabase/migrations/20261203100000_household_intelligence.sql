-- TwoFold, Milestone 2: household intelligence.
-- Calendar details on reminders (end time, place, amount, early alerts, snooze), home upkeep with a done log,
-- household projects linked to tasks, an important-information vault with private items, file attachments in a
-- private storage bucket, cached daily/weekly briefings, push subscriptions, delivery de-duplication and a private
-- calendar feed for phone calendars.

-- ── Calendar details on reminders ─────────────────────────────────────────────────────────────────

alter table public.reminders
  add column end_time time,
  add column location text check (char_length(location) <= 200),
  add column amount numeric(10, 2) check (amount is null or amount >= 0),
  -- Minutes before the start (or before 9:00 on the day, for all-day items) to send an alert. Null = TwoFold's default for the kind.
  add column alerts integer[] check (alerts is null or (cardinality(alerts) <= 4 and 0 <= all (alerts) and 525600 >= all (alerts))),
  add column snoozed_until timestamptz;

alter table public.reminders drop constraint reminders_kind_check;
alter table public.reminders add constraint reminders_kind_check
  check (kind in ('general', 'birthday', 'anniversary', 'appointment', 'bill', 'deadline', 'event', 'renewal', 'school', 'activity'));

-- ── Projects (before tasks reference them) ────────────────────────────────────────────────────────

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'planning' check (status in ('idea', 'planning', 'active', 'paused', 'done')),
  budget numeric(12, 2) check (budget is null or budget >= 0),
  spent numeric(12, 2) check (spent is null or spent >= 0),
  target_date date,
  notes text check (char_length(notes) <= 8000),
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, household_id)
);
create index projects_household on public.projects (household_id) where deleted_at is null;
create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();
create trigger projects_keep before update on public.projects for each row execute function public.keep_ownership();

alter table public.tasks add column project_id uuid;
alter table public.tasks add constraint tasks_project_same_household
  foreign key (project_id, household_id) references public.projects (id, household_id) on delete set null (project_id);
create index tasks_project on public.tasks (project_id) where project_id is not null;

-- ── Home upkeep ───────────────────────────────────────────────────────────────────────────────────

create table public.info_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null default 'other' check (kind in ('appliance', 'warranty', 'contractor', 'instructions', 'product', 'document', 'other')),
  title text not null check (char_length(title) between 1 and 120),
  -- Labelled fields (model number, serial, phone, website...). Kept small.
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 8000),
  notes text check (char_length(notes) <= 8000),
  expires_on date,
  is_private boolean not null default false,
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, household_id)
);
create index info_items_household on public.info_items (household_id, kind) where deleted_at is null;
create trigger info_items_touch before update on public.info_items for each row execute function public.touch_updated_at();
create trigger info_items_keep before update on public.info_items for each row execute function public.keep_ownership();

create table public.maintenance (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  area text not null default 'other'
    check (area in ('hvac', 'safety', 'water', 'appliance', 'seasonal', 'vehicle', 'inspection', 'exterior', 'other')),
  every_n smallint not null default 3 check (every_n between 1 and 400),
  every_unit text not null default 'months' check (every_unit in ('days', 'weeks', 'months', 'years')),
  last_done date,
  next_due date,
  assignee_id uuid references auth.users (id) on delete set null,
  notes text check (char_length(notes) <= 4000),
  info_id uuid,
  source_entry_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, household_id),
  foreign key (info_id, household_id) references public.info_items (id, household_id) on delete set null (info_id)
);
create index maintenance_household on public.maintenance (household_id, next_due) where deleted_at is null;
create trigger maintenance_touch before update on public.maintenance for each row execute function public.touch_updated_at();
create trigger maintenance_keep before update on public.maintenance for each row execute function public.keep_ownership();
create trigger maintenance_assignee before insert or update of assignee_id on public.maintenance for each row execute function public.check_assignee();

create table public.maintenance_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  maintenance_id uuid not null,
  done_on date not null,
  done_by uuid references auth.users (id) on delete set null,
  note text check (char_length(note) <= 1000),
  cost numeric(10, 2) check (cost is null or cost >= 0),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (maintenance_id, household_id) references public.maintenance (id, household_id) on delete cascade
);
create index maintenance_log_item on public.maintenance_log (maintenance_id, done_on desc);
create trigger maintenance_log_touch before update on public.maintenance_log for each row execute function public.touch_updated_at();
create trigger maintenance_log_keep before update on public.maintenance_log for each row execute function public.keep_ownership();

-- ── Files: photos for projects, documents and receipts for important information ─────────────────

create table public.files (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  entity text not null check (entity in ('project', 'info')),
  entity_id uuid not null,
  -- Storage path: "<household_id>/<random>-<name>" in the private household-files bucket.
  path text not null unique check (char_length(path) <= 300),
  name text not null check (char_length(name) between 1 and 160),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  size integer not null check (size between 1 and 10485760),
  is_private boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (split_part(path, '/', 1) = household_id::text)
);
create index files_entity on public.files (entity, entity_id) where deleted_at is null;
create trigger files_touch before update on public.files for each row execute function public.touch_updated_at();
create trigger files_keep before update on public.files for each row execute function public.keep_ownership();

-- A file's privacy always follows the item it's attached to.
create or replace function public.files_follow_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.entity = 'info' then
    select i.is_private into new.is_private from public.info_items i where i.id = new.entity_id and i.household_id = new.household_id;
    if not found then raise exception 'unknown item' using errcode = '23503'; end if;
  else
    perform 1 from public.projects p where p.id = new.entity_id and p.household_id = new.household_id;
    if not found then raise exception 'unknown project' using errcode = '23503'; end if;
    new.is_private := false;
  end if;
  return new;
end;
$$;
create trigger files_parent before insert or update of entity, entity_id on public.files for each row execute function public.files_follow_parent();

create or replace function public.info_privacy_to_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_private is distinct from old.is_private then
    update public.files set is_private = new.is_private where entity = 'info' and entity_id = new.id;
  end if;
  return new;
end;
$$;
create trigger info_items_privacy after update of is_private on public.info_items for each row execute function public.info_privacy_to_files();

-- ── Briefings (written by the server, shared by both partners, one per household per day/week) ─────

create table public.briefings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('daily', 'weekly')),
  for_date date not null,
  body text not null check (char_length(body) between 1 and 1500),
  facts_hash text not null check (char_length(facts_hash) <= 80),
  provider text not null default 'local' check (char_length(provider) <= 40),
  model text check (char_length(model) <= 80),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, kind, for_date)
);
create trigger briefings_touch before update on public.briefings for each row execute function public.touch_updated_at();
create trigger briefings_keep before update on public.briefings for each row execute function public.keep_ownership();

-- ── Push subscriptions and delivery de-duplication ───────────────────────────────────────────────

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  device text check (char_length(device) <= 120),
  failures smallint not null default 0,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

-- Server-only: which alert went to whom, so nothing is sent twice.
create table public.notification_deliveries (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 200),
  channel text not null check (channel in ('push', 'email', 'in_app')),
  sent_at timestamptz not null default now(),
  primary key (user_id, key, channel)
);
create index notification_deliveries_sent on public.notification_deliveries (sent_at);

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('assigned', 'joined', 'reminder', 'briefing', 'partner_activity', 'system', 'deadline', 'maintenance'));

-- ── Private calendar feed (subscribe from Apple/Google Calendar; read-only) ──────────────────────

create table public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index calendar_feeds_user on public.calendar_feeds (user_id);

create or replace function public.create_calendar_feed(hid uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null or not public.is_household_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  update public.calendar_feeds set revoked_at = now() where user_id = auth.uid() and household_id = hid and revoked_at is null;
  insert into public.calendar_feeds (household_id, user_id, token_hash)
  values (hid, auth.uid(), encode(extensions.digest(raw, 'sha256'), 'hex'));
  return raw;
end;
$$;

create or replace function public.revoke_calendar_feed(hid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.calendar_feeds set revoked_at = now() where user_id = auth.uid() and household_id = hid and revoked_at is null;
$$;

-- What a calendar app sees with a valid feed link: the household's dated items, nothing else.
-- The feed stops working the moment it's revoked or its owner leaves the household.
create or replace function public.calendar_feed(feed_token text)
returns table (
  uid text, title text, kind text, on_date date, start_time time, end_time time, location text, notes text,
  recurrence jsonb, updated_at timestamptz, household_name text, household_tz text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  f public.calendar_feeds;
begin
  select * into f from public.calendar_feeds
   where token_hash = encode(extensions.digest(coalesce(feed_token, ''), 'sha256'), 'hex') and revoked_at is null;
  if not found or not exists (select 1 from public.household_members m where m.household_id = f.household_id and m.user_id = f.user_id) then
    return;
  end if;
  return query
    select 'r-' || r.id::text, r.title, r.kind, r.remind_on, r.remind_time, r.end_time, r.location, r.notes, r.recurrence, r.updated_at, h.name, h.timezone
      from public.reminders r join public.households h on h.id = r.household_id
     where r.household_id = f.household_id and r.deleted_at is null and not r.done
    union all
    select 't-' || t.id::text, t.title, 'task', t.due_date, t.due_time, null::time, null::text, t.notes, t.recurrence, t.updated_at, h.name, h.timezone
      from public.tasks t join public.households h on h.id = t.household_id
     where t.household_id = f.household_id and t.deleted_at is null and t.status = 'open' and t.due_date is not null
    union all
    select 'm-' || m.id::text, m.title, 'maintenance', m.next_due, null::time, null::time, null::text, m.notes, null::jsonb, m.updated_at, h.name, h.timezone
      from public.maintenance m join public.households h on h.id = m.household_id
     where m.household_id = f.household_id and m.deleted_at is null and m.next_due is not null;
end;
$$;

-- ── Activity history for the new shared tables ───────────────────────────────────────────────────

create trigger projects_activity after insert or update on public.projects for each row execute function public.log_activity();
create trigger maintenance_activity after insert or update on public.maintenance for each row execute function public.log_activity();
create trigger info_items_activity after insert or update on public.info_items for each row execute function public.log_activity();

-- ── Row Level Security ───────────────────────────────────────────────────────────────────────────

alter table public.projects enable row level security;
alter table public.info_items enable row level security;
alter table public.maintenance enable row level security;
alter table public.maintenance_log enable row level security;
alter table public.files enable row level security;
alter table public.briefings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.calendar_feeds enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'maintenance', 'maintenance_log', 'briefings'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_household_member(household_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_household_member(household_id) and created_by = auth.uid())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id))', t || '_update', t);
  end loop;
end;
$$;

-- Important information and its files: private items are only visible to (and editable by) their author.
create policy info_items_select on public.info_items for select to authenticated
  using (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()));
create policy info_items_insert on public.info_items for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = auth.uid());
create policy info_items_update on public.info_items for update to authenticated
  using (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()));

create policy files_select on public.files for select to authenticated
  using (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()));
create policy files_insert on public.files for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = auth.uid());
create policy files_update on public.files for update to authenticated
  using (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_household_member(household_id) and (not is_private or created_by = auth.uid()));

create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy calendar_feeds_own on public.calendar_feeds for select to authenticated using (user_id = auth.uid());
-- notification_deliveries: no policies (server only).

revoke all on public.projects, public.info_items, public.maintenance, public.maintenance_log, public.files, public.briefings,
  public.push_subscriptions, public.notification_deliveries, public.calendar_feeds from anon;
revoke delete on public.projects, public.info_items, public.maintenance, public.maintenance_log, public.files, public.briefings from authenticated;
revoke insert, update, delete on public.notification_deliveries, public.calendar_feeds from authenticated;
revoke select on public.notification_deliveries from authenticated;
-- Subscriptions: a device can be added and removed, never edited into someone else's.
revoke update on public.push_subscriptions from authenticated;

revoke execute on function public.calendar_feed(text), public.create_calendar_feed(uuid), public.revoke_calendar_feed(uuid),
  public.files_follow_parent(), public.info_privacy_to_files() from public, anon;
grant execute on function public.calendar_feed(text) to anon, authenticated;
grant execute on function public.create_calendar_feed(uuid), public.revoke_calendar_feed(uuid) to authenticated;

-- ── Storage: one private bucket; paths start with the household id ──────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('household-files', 'household-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

-- The household a storage path belongs to, or null for anything that isn't "<uuid>/...".
create or replace function public.storage_household(object_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return split_part(object_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;
grant execute on function public.storage_household(text) to authenticated;

-- Reading a file needs its record (so private documents stay private); uploading needs membership.
create policy household_files_read on storage.objects for select to authenticated
  using (
    bucket_id = 'household-files'
    and exists (
      select 1 from public.files f
       where f.path = storage.objects.name and f.deleted_at is null
         and public.is_household_member(f.household_id) and (not f.is_private or f.created_by = auth.uid())
    )
  );
create policy household_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'household-files' and public.is_household_member(public.storage_household(name)));
create policy household_files_remove on storage.objects for delete to authenticated
  using (
    bucket_id = 'household-files'
    and exists (
      select 1 from public.files f
       where f.path = storage.objects.name and public.is_household_member(f.household_id)
         and (not f.is_private or f.created_by = auth.uid())
    )
  );

-- ── Realtime ─────────────────────────────────────────────────────────────────────────────────────

alter publication supabase_realtime add table
  public.projects, public.info_items, public.maintenance, public.maintenance_log, public.files, public.briefings;

-- ── The Brain can now file into the new modules ──────────────────────────────────────────────────

alter table public.ai_actions drop constraint ai_actions_destination_check;
alter table public.ai_actions add constraint ai_actions_destination_check
  check (destination in ('tasks', 'shopping_items', 'reminders', 'notes', 'maintenance', 'projects', 'info_items'));

-- ── History: marking upkeep done reads as "completed", not "updated" ─────────────────────────────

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
    return new; -- private items leave no trace in shared history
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
    elsif entity = 'maintenance' and (to_jsonb(new) ->> 'last_done') is not null
      and (to_jsonb(new) ->> 'last_done') is distinct from (to_jsonb(old) ->> 'last_done') then verb := 'completed';
    elsif (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then return new;
    else verb := 'updated';
    end if;
  end if;
  insert into public.activity_log (household_id, actor_id, verb, entity, entity_id, summary)
  values (new.household_id, auth.uid(), verb, entity, new.id, label);
  return new;
end;
$$;

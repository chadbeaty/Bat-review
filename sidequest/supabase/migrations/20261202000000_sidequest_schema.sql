-- Sidequest schema: families, preferences, quest history, ratings, sharing, AI cost logs, subscriptions, usage limits,
-- analytics events, reports and admin metrics. Every private table has Row Level Security: a user reaches only their
-- own rows. Library quests live in the app code; only AI-generated, hunt and shared quests are stored here.
-- Every signed-in user (including Supabase anonymous users, which the app creates silently on first open) gets a
-- profile and a free subscription row from the signup trigger.

create extension if not exists pgcrypto;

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

-- ── Profiles, admins, subscriptions, usage ───────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  referral_code text not null unique default substr(encode(gen_random_bytes(6), 'hex'), 1, 8),
  referred_by text check (char_length(referred_by) <= 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete')),
  billing_interval text check (billing_interval in ('month', 'year')),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();

create table public.usage_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  ai_generations integer not null default 0 check (ai_generations >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, period)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.subscriptions (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ── Households ───────────────────────────────────────────────────────────────────────────────────

create table public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null check (char_length(client_id) <= 64),
  name text check (char_length(name) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, client_id)
);
create index households_owner_idx on public.households (owner_id);
create trigger households_touch before update on public.households for each row execute function public.touch_updated_at();

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null check (char_length(client_id) <= 64),
  kind text not null check (kind in ('adult', 'child')),
  display_name text not null default '' check (char_length(display_name) <= 40),
  age smallint check (age between 0 and 17),
  interests text[] not null default '{}' check (cardinality(interests) <= 20),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, client_id),
  check (kind = 'child' or age is null)
);
create index household_members_household_idx on public.household_members (household_id);
create index household_members_owner_idx on public.household_members (owner_id);
create trigger household_members_touch before update on public.household_members for each row execute function public.touch_updated_at();

create table public.preferences (
  household_id uuid primary key references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  budget text not null default '10' check (budget in ('free', '10', '25', '50', 'flex')),
  radius_miles smallint not null default 5 check (radius_miles between 0 and 50),
  transport text not null default 'car' check (transport in ('car', 'walk', 'bike', 'transit')),
  setting text not null default 'either' check (setting in ('indoor', 'outdoor', 'either')),
  interests text[] not null default '{}' check (cardinality(interests) <= 20),
  dislikes text[] not null default '{}' check (cardinality(dislikes) <= 20),
  -- Rounded to ~1 km by the app before it is ever stored.
  location_lat numeric(5, 2) check (location_lat between -90 and 90),
  location_lon numeric(5, 2) check (location_lon between -180 and 180),
  location_label text check (char_length(location_label) <= 80),
  onboarded_at timestamptz,
  updated_at timestamptz not null default now()
);
create index preferences_owner_idx on public.preferences (owner_id);
create trigger preferences_touch before update on public.preferences for each row execute function public.touch_updated_at();

-- ── Quests ───────────────────────────────────────────────────────────────────────────────────────

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  quest_key text not null unique check (char_length(quest_key) <= 120),
  source text not null check (source in ('library', 'ai', 'hunt')),
  title text not null check (char_length(title) <= 80),
  category text not null check (char_length(category) <= 40),
  content jsonb not null check (pg_column_size(content) < 20000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index quests_created_by_idx on public.quests (created_by);

create table public.quest_steps (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  position smallint not null check (position >= 0),
  title text check (char_length(title) <= 80),
  body text not null check (char_length(body) <= 500),
  tip text check (char_length(tip) <= 240),
  unique (quest_id, position)
);

create table public.quest_events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_key text not null check (char_length(quest_key) <= 120),
  type text not null check (type in ('served', 'viewed', 'started', 'completed', 'skipped', 'dismissed', 'saved', 'unsaved', 'shared')),
  category text not null check (char_length(category) <= 40),
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  title text not null check (char_length(title) <= 80),
  source text not null default 'library' check (source in ('library', 'ai', 'hunt')),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index quest_events_user_time_idx on public.quest_events (user_id, occurred_at desc);
create index quest_events_type_time_idx on public.quest_events (type, occurred_at desc);

create table public.saved_quests (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_key text not null check (char_length(quest_key) <= 120),
  snapshot jsonb not null check (pg_column_size(snapshot) < 20000),
  created_at timestamptz not null default now(),
  primary key (user_id, quest_key)
);

create table public.completed_quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_key text not null check (char_length(quest_key) <= 120),
  snapshot jsonb not null check (pg_column_size(snapshot) < 20000),
  minutes integer check (minutes between 0 and 1440),
  completed_at timestamptz not null default now()
);
create index completed_quests_user_idx on public.completed_quests (user_id, completed_at desc);

create table public.quest_ratings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_key text not null check (char_length(quest_key) <= 120),
  fun smallint not null check (fun between 1 and 5),
  difficulty smallint not null check (difficulty between 1 and 5),
  cost_accuracy text not null check (cost_accuracy in ('less', 'right', 'more')),
  again boolean not null,
  note text check (char_length(note) <= 500),
  rated_at timestamptz not null default now(),
  primary key (user_id, quest_key)
);
create index quest_ratings_key_idx on public.quest_ratings (quest_key);

-- Public share pages. Content is the quest only (no names, no location beyond a public venue).
create table public.shared_quests (
  slug text primary key check (slug ~ '^[a-z0-9-]{6,40}$'),
  quest_key text not null check (char_length(quest_key) <= 120),
  content jsonb not null check (pg_column_size(content) < 20000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index shared_quests_creator_idx on public.shared_quests (created_by);

create table public.hidden_quests (
  quest_key text primary key check (char_length(quest_key) <= 120),
  reason text check (char_length(reason) <= 200),
  hidden_at timestamptz not null default now()
);

create table public.quest_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_key text not null check (char_length(quest_key) <= 120),
  reason text not null check (reason in ('unsafe', 'wrong-info', 'not-fun', 'inappropriate', 'other')),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'hidden')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index quest_reports_status_idx on public.quest_reports (status, created_at desc);

-- ── Operations: AI logs, analytics, feedback, referrals ──────────────────────────────────────────

create table public.ai_generation_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  provider text not null check (char_length(provider) <= 40),
  model text not null check (char_length(model) <= 80),
  template text not null check (char_length(template) <= 40),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  latency_ms integer not null default 0,
  cache_hit boolean not null default false,
  status text not null check (status in ('ok', 'fallback', 'error', 'blocked')),
  error text check (char_length(error) <= 500),
  created_at timestamptz not null default now()
);
create index ai_logs_time_idx on public.ai_generation_logs (created_at desc);

create table public.analytics_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device_id text check (char_length(device_id) <= 64),
  name text not null check (name ~ '^[a-z_]{2,40}$'),
  props jsonb not null default '{}' check (pg_column_size(props) < 2000),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index analytics_events_name_time_idx on public.analytics_events (name, occurred_at desc);
create index analytics_events_user_time_idx on public.analytics_events (user_id, occurred_at desc);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_code text not null check (char_length(referrer_code) <= 16),
  referred_user uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ── Row Level Security ───────────────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_limits enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.preferences enable row level security;
alter table public.quests enable row level security;
alter table public.quest_steps enable row level security;
alter table public.quest_events enable row level security;
alter table public.saved_quests enable row level security;
alter table public.completed_quests enable row level security;
alter table public.quest_ratings enable row level security;
alter table public.shared_quests enable row level security;
alter table public.hidden_quests enable row level security;
alter table public.quest_reports enable row level security;
alter table public.ai_generation_logs enable row level security;
alter table public.analytics_events enable row level security;
alter table public.feedback enable row level security;
alter table public.referrals enable row level security;

create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "admins see themselves" on public.admins for select to authenticated using (user_id = auth.uid());

-- Subscriptions are written only by the billing webhook (service role). Users read their own.
create policy "own subscription" on public.subscriptions for select to authenticated using (user_id = auth.uid());
create policy "own usage" on public.usage_limits for select to authenticated using (user_id = auth.uid());

create policy "own households" on public.households for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own members" on public.household_members for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.households h where h.id = household_id and h.owner_id = auth.uid()));
create policy "own preferences" on public.preferences for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.households h where h.id = household_id and h.owner_id = auth.uid()));

-- Stored quests: the creator reads and writes their own; shared ones are readable through shared_quests.
create policy "own quests" on public.quests for select to authenticated using (created_by = auth.uid());
create policy "create own quests" on public.quests for insert to authenticated with check (created_by = auth.uid());
create policy "own quest steps" on public.quest_steps for select to authenticated using (exists (select 1 from public.quests q where q.id = quest_id and q.created_by = auth.uid()));
create policy "create own quest steps" on public.quest_steps for insert to authenticated with check (exists (select 1 from public.quests q where q.id = quest_id and q.created_by = auth.uid()));

create policy "own events" on public.quest_events for select to authenticated using (user_id = auth.uid());
create policy "log own events" on public.quest_events for insert to authenticated with check (user_id = auth.uid());
create policy "own saved" on public.saved_quests for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own completed" on public.completed_quests for select to authenticated using (user_id = auth.uid());
create policy "log own completed" on public.completed_quests for insert to authenticated with check (user_id = auth.uid());
create policy "own ratings" on public.quest_ratings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "anyone reads shared quests" on public.shared_quests for select to anon, authenticated using (true);
create policy "share own quests" on public.shared_quests for insert to authenticated with check (created_by = auth.uid());
create policy "anyone reads hidden list" on public.hidden_quests for select to anon, authenticated using (true);

create policy "report quests" on public.quest_reports for insert to authenticated with check (user_id = auth.uid());
create policy "own reports" on public.quest_reports for select to authenticated using (user_id = auth.uid());
create policy "log own analytics" on public.analytics_events for insert to authenticated with check (user_id = auth.uid());
create policy "send feedback" on public.feedback for insert to authenticated with check (user_id = auth.uid());
-- ai_generation_logs and referrals: no direct access; written through the functions below, read by admin_metrics().

revoke all on public.ai_generation_logs, public.referrals, public.admins from anon;
revoke insert, update, delete on public.subscriptions, public.usage_limits, public.hidden_quests from anon, authenticated;

-- ── Functions the app calls ──────────────────────────────────────────────────────────────────────

-- Counts one AI generation against this month's allowance. Free: 15/month. Premium: 100/month (a cost guardrail).
-- When the beta unlock is on, the app passes beta => true and everyone gets the premium allowance.
create or replace function public.consume_ai_generation(n integer default 1, beta boolean default false)
returns table (allowed boolean, used integer, quota integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p text := to_char(now() at time zone 'utc', 'YYYY-MM');
  plan_now text;
  q integer;
  u integer;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if n < 1 or n > 5 then
    raise exception 'bad count';
  end if;
  select s.plan into plan_now from public.subscriptions s where s.user_id = uid and s.status in ('active', 'trialing');
  q := case when coalesce(plan_now, 'free') = 'premium' or beta then 100 else 15 end;
  insert into public.usage_limits (user_id, period) values (uid, p) on conflict do nothing;
  select ul.ai_generations into u from public.usage_limits ul where ul.user_id = uid and ul.period = p for update;
  if u + n > q then
    return query select false, u, q;
    return;
  end if;
  update public.usage_limits set ai_generations = ai_generations + n, updated_at = now() where user_id = uid and period = p;
  return query select true, u + n, q;
end;
$$;

create or replace function public.log_ai_generation(
  p_provider text, p_model text, p_template text, p_input_tokens integer, p_output_tokens integer,
  p_cost_usd numeric, p_latency_ms integer, p_cache_hit boolean, p_status text, p_error text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ai_generation_logs (user_id, provider, model, template, input_tokens, output_tokens, cost_usd, latency_ms, cache_hit, status, error)
  values (auth.uid(), left(p_provider, 40), left(p_model, 80), left(p_template, 40), greatest(p_input_tokens, 0), greatest(p_output_tokens, 0),
          greatest(p_cost_usd, 0), greatest(p_latency_ms, 0), p_cache_hit, p_status, left(p_error, 500));
$$;

create or replace function public.claim_referral(code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or code is null or char_length(code) > 16 then
    return false;
  end if;
  if not exists (select 1 from public.profiles where referral_code = code and id <> auth.uid()) then
    return false;
  end if;
  insert into public.referrals (referrer_code, referred_user) values (code, auth.uid()) on conflict do nothing;
  update public.profiles set referred_by = code where id = auth.uid() and referred_by is null;
  return true;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- Admin dashboard numbers. Aggregates only: no names, no locations, no individual histories.
create or replace function public.admin_metrics(days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;

  with active as (
    select user_id, date_trunc('day', occurred_at) d from public.analytics_events where occurred_at >= since
  ),
  first_seen as (
    select user_id, min(occurred_at) first_at from public.analytics_events group by user_id
  ),
  cohorts as (
    select date_trunc('week', f.first_at) cohort, f.user_id from first_seen f where f.first_at >= now() - interval '10 weeks'
  ),
  retention as (
    select c.cohort,
           count(distinct c.user_id) users,
           count(distinct e1.user_id) w1,
           count(distinct e2.user_id) w2,
           count(distinct e4.user_id) w4
    from cohorts c
    left join public.analytics_events e1 on e1.user_id = c.user_id and e1.occurred_at >= c.cohort + interval '7 days' and e1.occurred_at < c.cohort + interval '14 days'
    left join public.analytics_events e2 on e2.user_id = c.user_id and e2.occurred_at >= c.cohort + interval '14 days' and e2.occurred_at < c.cohort + interval '21 days'
    left join public.analytics_events e4 on e4.user_id = c.user_id and e4.occurred_at >= c.cohort + interval '28 days' and e4.occurred_at < c.cohort + interval '35 days'
    group by c.cohort
  )
  select jsonb_build_object(
    'since', since,
    'total_users', (select count(*) from auth.users),
    'active_users_7d', (select count(distinct user_id) from public.analytics_events where occurred_at >= now() - interval '7 days'),
    'active_users_period', (select count(distinct user_id) from active),
    'repeat_users_period', (select count(*) from (select user_id from active group by user_id having count(distinct d) >= 2) r),
    'onboarding_started', (select count(distinct user_id) from public.analytics_events where name = 'onboarding_started' and occurred_at >= since),
    'onboarding_completed', (select count(distinct user_id) from public.analytics_events where name = 'onboarding_completed' and occurred_at >= since),
    'bored_presses', (select count(*) from public.analytics_events where name = 'bored_pressed' and occurred_at >= since),
    'quest_generations', (select count(*) from public.analytics_events where name = 'quests_generated' and occurred_at >= since),
    'quest_starts', (select count(*) from public.quest_events where type = 'started' and occurred_at >= since),
    'quest_completions', (select count(*) from public.quest_events where type = 'completed' and occurred_at >= since),
    'saves', (select count(*) from public.quest_events where type = 'saved' and occurred_at >= since),
    'shares', (select count(*) from public.quest_events where type = 'shared' and occurred_at >= since),
    'ratings', (select count(*) from public.quest_ratings where rated_at >= since),
    'avg_fun', (select round(avg(fun)::numeric, 2) from public.quest_ratings where rated_at >= since),
    'premium_active', (select count(*) from public.subscriptions where plan = 'premium' and status in ('active', 'trialing')),
    'premium_monthly', (select count(*) from public.subscriptions where plan = 'premium' and status in ('active', 'trialing') and billing_interval = 'month'),
    'premium_yearly', (select count(*) from public.subscriptions where plan = 'premium' and status in ('active', 'trialing') and billing_interval = 'year'),
    'checkout_started', (select count(*) from public.analytics_events where name = 'checkout_started' and occurred_at >= since),
    'ai_requests', (select count(*) from public.ai_generation_logs where created_at >= since),
    'ai_errors', (select count(*) from public.ai_generation_logs where created_at >= since and status in ('error', 'fallback')),
    'ai_cache_hits', (select count(*) from public.ai_generation_logs where created_at >= since and cache_hit),
    'ai_cost_usd', (select coalesce(sum(cost_usd), 0) from public.ai_generation_logs where created_at >= since),
    'open_reports', (select count(*) from public.quest_reports where status = 'open'),
    'weekly_retention', (select coalesce(jsonb_agg(jsonb_build_object('cohort', cohort, 'users', users, 'w1', w1, 'w2', w2, 'w4', w4) order by cohort), '[]'::jsonb) from retention),
    'top_quests', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select split_part(quest_key, '@', 1) quest_key, max(title) title, count(*) completions
        from public.quest_events where type = 'completed' and occurred_at >= since
        group by 1 order by 3 desc limit 10
      ) t
    ),
    'low_rated', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select split_part(quest_key, '@', 1) quest_key, round(avg(fun)::numeric, 2) avg_fun, count(*) n
        from public.quest_ratings group by 1 having count(*) >= 3 and avg(fun) < 2.75 order by 2 limit 20
      ) t
    )
  ) into result;
  return result;
end;
$$;

create or replace function public.admin_reports()
returns table (id uuid, quest_key text, reason text, note text, status text, created_at timestamptz, quest_title text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;
  return query
    select r.id, r.quest_key, r.reason, r.note, r.status, r.created_at,
           coalesce((select q.title from public.quests q where q.quest_key = split_part(r.quest_key, '@', 1)), split_part(r.quest_key, '@', 1))
    from public.quest_reports r
    order by (r.status = 'open') desc, r.created_at desc
    limit 100;
end;
$$;

create or replace function public.admin_resolve_report(report_id uuid, hide boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;
  update public.quest_reports set status = case when hide then 'hidden' else 'resolved' end, resolved_at = now()
  where id = report_id returning split_part(quest_key, '@', 1) into k;
  if hide and k is not null then
    insert into public.hidden_quests (quest_key, reason) values (k, 'hidden after report') on conflict do nothing;
  end if;
end;
$$;

revoke execute on function public.consume_ai_generation(integer, boolean), public.log_ai_generation(text, text, text, integer, integer, numeric, integer, boolean, text, text),
  public.claim_referral(text), public.delete_my_account(), public.admin_metrics(integer), public.admin_reports(), public.admin_resolve_report(uuid, boolean),
  public.handle_new_user(), public.is_admin()
  from public, anon;
grant execute on function public.consume_ai_generation(integer, boolean), public.log_ai_generation(text, text, text, integer, integer, numeric, integer, boolean, text, text),
  public.claim_referral(text), public.delete_my_account(), public.admin_metrics(integer), public.admin_reports(), public.admin_resolve_report(uuid, boolean), public.is_admin()
  to authenticated;

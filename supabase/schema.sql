-- Run this once: Supabase dashboard > SQL Editor > New query > paste > Run.
create table if not exists events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  visitor uuid not null,   -- random id kept in the player's browser
  session uuid not null,   -- one per page load
  name text not null default '',
  event text not null,
  detail text not null default '',
  device text not null default ''
);
create index if not exists events_at on events (at);

-- No policies on purpose: the public keys can neither read nor write this table.
-- Only the server, using the secret key, can.
alter table events enable row level security;

create or replace function admin_stats(days int default 7) returns jsonb
language sql stable as $$
  with e as (
    select * from events where at > now() - make_interval(days => days)
  ),
  s as (
    select session, visitor, max(name) as name, max(device) as device,
           min(at) as first, max(at) as last,
           count(*) filter (where event <> 'ping') as actions
    from e group by session, visitor
  )
  select jsonb_build_object(
    'live', (select count(distinct session) from events where at > now() - interval '2 minutes'),
    'visitors', (select count(distinct visitor) from e),
    'sessions', (select count(*) from s),
    'minutes', (select coalesce(round((avg(extract(epoch from last - first)) / 60)::numeric, 1), 0) from s),
    'daily', (select coalesce(jsonb_agg(d order by d.day), '[]') from (
      select (at at time zone 'Asia/Kolkata')::date as day, count(distinct visitor) as visitors, count(distinct session) as sessions
      from e group by 1) d),
    'events', (select coalesce(jsonb_agg(t order by t.total desc), '[]') from (
      select event, count(*) as total, count(distinct visitor) as people
      from e where event <> 'ping' group by event) t),
    'details', (select coalesce(jsonb_agg(t order by t.total desc), '[]') from (
      select event, detail, count(*) as total, count(distinct visitor) as people
      from e where event <> 'ping' and detail <> '' group by event, detail order by count(*) desc limit 60) t),
    'recent', (select coalesce(jsonb_agg(r order by r.last desc), '[]') from (
      select name, device, first, last, actions from s order by last desc limit 50) r)
  )
$$;
revoke execute on function admin_stats(int) from public, anon, authenticated;
grant execute on function admin_stats(int) to service_role;

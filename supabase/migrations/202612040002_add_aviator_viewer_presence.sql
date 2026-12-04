create table if not exists public.lagobet_aviator_presence (
  viewer_id uuid primary key,
  last_seen timestamptz not null default now()
);
create index if not exists lagobet_aviator_presence_last_seen_idx on public.lagobet_aviator_presence (last_seen desc);
alter table public.lagobet_aviator_presence enable row level security;
revoke all on public.lagobet_aviator_presence from anon, authenticated;

create or replace function public.lagobet_aviator_presence_ping(p_viewer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.lagobet_aviator_presence (viewer_id, last_seen)
  values (p_viewer_id, now())
  on conflict (viewer_id) do update set last_seen = excluded.last_seen;

  delete from public.lagobet_aviator_presence where last_seen < now() - interval '10 minutes';

  select count(*)::integer into v_count
  from public.lagobet_aviator_presence
  where last_seen > now() - interval '45 seconds';

  return v_count;
end;
$$;

revoke all on function public.lagobet_aviator_presence_ping(uuid) from public;
grant execute on function public.lagobet_aviator_presence_ping(uuid) to anon, authenticated;

drop function if exists public.lagobet_aviator_online_players();

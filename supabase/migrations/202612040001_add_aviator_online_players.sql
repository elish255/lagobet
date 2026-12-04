create or replace function public.lagobet_aviator_online_players()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct user_id)::integer
  from public.lagobet_aviator_bets
  where status = 'active'
    and created_at > now() - interval '2 minutes';
$$;

revoke all on function public.lagobet_aviator_online_players() from public;
grant execute on function public.lagobet_aviator_online_players() to anon, authenticated;

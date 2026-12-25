begin;

alter table public.lagobet_events
  add column if not exists disabled_market_ids jsonb not null default '[]'::jsonb;

do $migration$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'lagobet_events_disabled_market_ids_array'
       and conrelid = 'public.lagobet_events'::regclass
  ) then
    alter table public.lagobet_events
      add constraint lagobet_events_disabled_market_ids_array
      check (jsonb_typeof(disabled_market_ids) = 'array');
  end if;
end;
$migration$;

create or replace function public.lagobet_reject_disabled_market_selection()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_disabled_market_ids jsonb;
begin
  if new.market_id is null then
    return new;
  end if;

  select e.disabled_market_ids
    into v_disabled_market_ids
    from public.lagobet_events e
   where e.id = new.event_id;

  if coalesce(v_disabled_market_ids, '[]'::jsonb) @> jsonb_build_array(new.market_id) then
    raise exception 'This market is no longer available';
  end if;

  return new;
end;
$function$;

revoke all on function public.lagobet_reject_disabled_market_selection() from public;

drop trigger if exists lagobet_reject_disabled_market_selection on public.lagobet_bet_selections;
create trigger lagobet_reject_disabled_market_selection
before insert or update of event_id, market_id on public.lagobet_bet_selections
for each row
execute function public.lagobet_reject_disabled_market_selection();

commit;

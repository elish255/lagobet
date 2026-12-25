begin;

alter table public.lagobet_events
  add column if not exists planned_home_score integer,
  add column if not exists planned_away_score integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_home_score_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_home_score_check
      check (planned_home_score is null or planned_home_score between 0 and 20);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_away_score_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_away_score_check
      check (planned_away_score is null or planned_away_score between 0 and 20);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_score_pair_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_score_pair_check
      check ((planned_home_score is null) = (planned_away_score is null));
  end if;
end $$;

commit;

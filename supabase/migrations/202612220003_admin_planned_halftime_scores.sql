begin;

alter table public.lagobet_events
  add column if not exists planned_halftime_home_score integer,
  add column if not exists planned_halftime_away_score integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_halftime_home_score_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_halftime_home_score_check
      check (planned_halftime_home_score is null or planned_halftime_home_score between 0 and 20);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_halftime_away_score_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_halftime_away_score_check
      check (planned_halftime_away_score is null or planned_halftime_away_score between 0 and 20);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_halftime_pair_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_halftime_pair_check
      check ((planned_halftime_home_score is null) = (planned_halftime_away_score is null));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'lagobet_events_planned_halftime_not_over_fulltime_check') then
    alter table public.lagobet_events add constraint lagobet_events_planned_halftime_not_over_fulltime_check
      check (
        planned_halftime_home_score is null
        or (
          planned_home_score is not null
          and planned_away_score is not null
          and planned_halftime_home_score <= planned_home_score
          and planned_halftime_away_score <= planned_away_score
        )
      );
  end if;
end $$;

commit;

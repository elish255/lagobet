alter table public.lagobet_bet_selections add column if not exists halftime_score text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lagobet_bet_selections_halftime_score_check') then
    alter table public.lagobet_bet_selections
      add constraint lagobet_bet_selections_halftime_score_check check (halftime_score is null or halftime_score ~ '^[0-9]{1,3}-[0-9]{1,3}$');
  end if;
end $$;

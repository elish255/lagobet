alter table public.lagobet_bet_selections
  add column if not exists result text not null default 'pending',
  add column if not exists score text,
  add column if not exists result_updated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lagobet_bet_selections_result_check') then
    alter table public.lagobet_bet_selections
      add constraint lagobet_bet_selections_result_check check (result in ('pending', 'won', 'lost', 'void'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lagobet_bet_selections_score_check') then
    alter table public.lagobet_bet_selections
      add constraint lagobet_bet_selections_score_check check (score is null or score ~ '^[0-9]{1,3}-[0-9]{1,3}$');
  end if;
end $$;

update public.lagobet_bet_selections s
set result = 'won', result_updated_at = now()
from public.lagobet_bets b
where b.id = s.bet_id and b.status = 'won' and s.result = 'pending';

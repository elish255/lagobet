begin;
create table public.lagobet_bet_history_hidden (
  user_id uuid not null references auth.users(id) on delete cascade,
  bet_id uuid not null references public.lagobet_bets(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, bet_id)
);

alter table public.lagobet_bet_history_hidden enable row level security;
revoke all on public.lagobet_bet_history_hidden from anon, authenticated;
grant select, insert, delete on public.lagobet_bet_history_hidden to authenticated;

create policy "Users can view their hidden bet history"
  on public.lagobet_bet_history_hidden for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can hide their settled bets from history"
  on public.lagobet_bet_history_hidden for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.lagobet_bets b
      where b.id = bet_id
        and b.user_id = auth.uid()
        and (b.status <> 'placed' or b.cashed_out_at is not null)
    )
  );

create policy "Users can restore their hidden bet history"
  on public.lagobet_bet_history_hidden for delete to authenticated
  using (auth.uid() = user_id);
commit;

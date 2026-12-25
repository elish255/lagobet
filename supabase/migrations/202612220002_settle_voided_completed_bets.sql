begin;

create or replace function public.lagobet_admin_settle_bet_with_voids(p_bet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_bet public.lagobet_bets%rowtype;
  v_selection record;
  v_selection_count integer := 0;
  v_has_won boolean := false;
  v_has_lost boolean := false;
  v_has_void boolean := false;
  v_effective_odds numeric := 1;
  v_result text;
  v_payout numeric(14,2);
  v_balance numeric(14,2);
begin
  select * into v_bet
  from public.lagobet_bets b
  where b.id = p_bet_id
  for update;

  if not found then raise exception 'Bet not found'; end if;
  if v_bet.status <> 'placed' or v_bet.cashed_out_at is not null then
    return jsonb_build_object('status', v_bet.status, 'already_settled', true);
  end if;

  for v_selection in
    select s.result, s.odds_at_placement
    from public.lagobet_bet_selections s
    where s.bet_id = v_bet.id
    order by s.id
    for update
  loop
    v_selection_count := v_selection_count + 1;
    if v_selection.result = 'pending' then raise exception 'Bet selections are not complete';
    elsif v_selection.result = 'won' then
      v_has_won := true;
      v_effective_odds := v_effective_odds * v_selection.odds_at_placement;
    elsif v_selection.result = 'lost' then v_has_lost := true;
    elsif v_selection.result = 'void' then v_has_void := true;
    else raise exception 'Invalid selection result';
    end if;
  end loop;

  if v_selection_count = 0 then raise exception 'Bet has no selections'; end if;

  if v_has_lost then
    v_result := 'lost';
    v_payout := 0;
  elsif v_has_void and not v_has_won then
    v_result := 'void';
    v_payout := v_bet.stake_tzs;
  elsif v_has_void then
    v_result := 'won';
    v_payout := round(v_bet.stake_tzs * v_effective_odds, 2);
    if v_payout < v_bet.stake_tzs or v_payout > v_bet.possible_payout_tzs then
      raise exception 'Adjusted payout is outside the original bet range';
    end if;
  else
    v_result := 'won';
    v_payout := v_bet.possible_payout_tzs;
  end if;

  if v_result in ('won', 'void') then
    update public.lagobet_wallets
    set balance_tzs = balance_tzs + v_payout, updated_at = now()
    where user_id = v_bet.user_id
    returning balance_tzs into v_balance;
    if v_balance is null then raise exception 'Wallet not found'; end if;

    insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
    values (
      v_bet.user_id,
      case when v_result = 'void' then 'refund_credit' else 'win_credit' end,
      v_payout,
      v_balance,
      v_bet.id
    );
  end if;

  update public.lagobet_bets
  set status = v_result,
      settled_at = now(),
      possible_payout_tzs = case when v_result in ('won', 'void') then v_payout else possible_payout_tzs end,
      total_odds = case when v_result = 'won' and v_has_void then v_effective_odds else total_odds end
  where id = v_bet.id;

  return jsonb_build_object(
    'status', v_result,
    'paid_tzs', case when v_result in ('won', 'void') then v_payout else 0 end
  );
end
$function$;

revoke all on function public.lagobet_admin_settle_bet_with_voids(uuid) from public, anon, authenticated;
grant execute on function public.lagobet_admin_settle_bet_with_voids(uuid) to service_role;

commit;

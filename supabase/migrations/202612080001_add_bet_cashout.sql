begin;

alter table public.lagobet_bets
  add column if not exists cashed_out_at timestamptz,
  add column if not exists cashout_tzs numeric(14,2);

alter table public.lagobet_wallet_transactions
  drop constraint if exists lagobet_wallet_transactions_kind_check;

alter table public.lagobet_wallet_transactions
  add constraint lagobet_wallet_transactions_kind_check
  check (kind = any (array[
    'deposit_credit'::text,
    'bet_debit'::text,
    'win_credit'::text,
    'refund_credit'::text,
    'withdrawal_debit'::text,
    'admin_credit'::text,
    'admin_debit'::text,
    'aviator_bet_debit'::text,
    'aviator_win_credit'::text,
    'aviator_refund_credit'::text,
    'mines_bet_debit'::text,
    'mines_win_credit'::text,
    'dice_bet_debit'::text,
    'dice_win_credit'::text,
    'bet_cashout_credit'::text
  ]));

create or replace function public.lagobet_bet_cashout_value(p_bet_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_bet public.lagobet_bets%rowtype;
  v_selection record;
  v_event public.lagobet_events%rowtype;
  v_price numeric(8,3);
  v_current_total numeric(14,6) := 1;
  v_amount numeric(14,2);
  v_margin constant numeric := 0.90;
begin
  select * into v_bet from public.lagobet_bets b where b.id = p_bet_id and b.user_id = p_user_id;
  if not found then return jsonb_build_object('available', false, 'reason', 'bet_not_found'); end if;
  if v_bet.cashed_out_at is not null then return jsonb_build_object('available', false, 'reason', 'already_cashed_out'); end if;
  if v_bet.status not in ('open', 'pending') then return jsonb_build_object('available', false, 'reason', 'bet_not_open'); end if;

  for v_selection in
    select s.event_id, s.market_id, s.outcome from public.lagobet_bet_selections s where s.bet_id = p_bet_id
  loop
    select e.* into v_event from public.lagobet_events e where e.id = v_selection.event_id;
    if not found or not v_event.is_active or v_event.status <> 'live' then
      return jsonb_build_object('available', false, 'reason', 'match_not_live');
    end if;
    if v_selection.market_id = any(v_event.disabled_market_ids) then
      return jsonb_build_object('available', false, 'reason', 'market_suspended');
    end if;

    select (m ->> 'odds')::numeric(8,3) into v_price
    from jsonb_array_elements(v_event.odds_markets) m
    where (m ->> 'market_id')::integer = v_selection.market_id and m ->> 'outcome' = v_selection.outcome
    limit 1;
    if v_price is null or v_price <= 1 then
      return jsonb_build_object('available', false, 'reason', 'odds_unavailable');
    end if;
    v_current_total := v_current_total * v_price;
  end loop;

  v_amount := least(round(v_bet.stake_tzs * (v_bet.total_odds / v_current_total) * v_margin, 2), v_bet.possible_payout_tzs);
  if v_amount < 1 then return jsonb_build_object('available', false, 'reason', 'value_too_low'); end if;

  return jsonb_build_object('available', true, 'reason', null, 'amount_tzs', v_amount);
end
$function$;

create or replace function public.lagobet_bet_cashout_quote(p_bet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return public.lagobet_bet_cashout_value(p_bet_id, auth.uid());
end
$function$;

create or replace function public.lagobet_cashout_bet(p_bet_id uuid)
returns numeric
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_quote jsonb;
  v_amount numeric(14,2);
  v_balance numeric(14,2);
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  perform 1 from public.lagobet_wallets w where w.user_id = v_user_id for update;
  perform 1 from public.lagobet_bets b where b.id = p_bet_id and b.user_id = v_user_id for update;
  if not found then raise exception 'Bet not found'; end if;

  v_quote := public.lagobet_bet_cashout_value(p_bet_id, v_user_id);
  if (v_quote ->> 'available')::boolean is not true then
    raise exception 'Cash out not available: %', v_quote ->> 'reason';
  end if;
  v_amount := (v_quote ->> 'amount_tzs')::numeric;

  update public.lagobet_bets set cashed_out_at = now(), cashout_tzs = v_amount where id = p_bet_id;

  update public.lagobet_wallets
  set balance_tzs = balance_tzs + v_amount, updated_at = now()
  where user_id = v_user_id
  returning balance_tzs into v_balance;

  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'bet_cashout_credit', v_amount, v_balance, p_bet_id);

  return v_amount;
end
$function$;

revoke all on function public.lagobet_bet_cashout_value(uuid, uuid) from public, anon, authenticated;
revoke all on function public.lagobet_bet_cashout_quote(uuid) from public, anon;
revoke all on function public.lagobet_cashout_bet(uuid) from public, anon;
grant execute on function public.lagobet_bet_cashout_quote(uuid) to authenticated;
grant execute on function public.lagobet_cashout_bet(uuid) to authenticated;

commit;

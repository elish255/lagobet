-- Bets are stored with status 'placed' until settled as 'won', 'lost', or 'void'.
-- Cash out must only accept bets that are still 'placed'.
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
  if v_bet.status <> 'placed' then return jsonb_build_object('available', false, 'reason', 'bet_not_open'); end if;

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

-- Settles the placed bets of the account identified by phone whose selections exactly match
-- the published slip. Only the service role may call it; the admin route checks admin access first.
create or replace function public.lagobet_admin_settle_slip_bets(p_phone text, p_selections jsonb, p_result text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_local text;
  v_e164 text;
  v_user_id uuid;
  v_bet record;
  v_balance numeric(14,2);
  v_settled integer := 0;
  v_paid numeric(14,2) := 0;
begin
  if p_result not in ('won', 'lost') then raise exception 'Invalid result'; end if;
  if p_selections is null or jsonb_typeof(p_selections) <> 'array' or jsonb_array_length(p_selections) < 1 then
    raise exception 'Invalid selections';
  end if;
  if v_digits !~ '^(0[67][0-9]{8}|255[67][0-9]{8})$' then raise exception 'Invalid phone'; end if;

  v_local := case when v_digits like '0%' then v_digits else '0' || substring(v_digits from 4) end;
  v_e164 := '255' || substring(v_local from 2);

  select u.id into v_user_id
  from auth.users u
  where regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') in (v_local, v_e164)
  limit 1;
  if v_user_id is null then raise exception 'User not found'; end if;

  perform 1 from public.lagobet_wallets w where w.user_id = v_user_id for update;

  for v_bet in
    select b.id, b.possible_payout_tzs
    from public.lagobet_bets b
    where b.user_id = v_user_id
      and b.status = 'placed'
      and b.cashed_out_at is null
      and (select count(*) from public.lagobet_bet_selections s where s.bet_id = b.id) = jsonb_array_length(p_selections)
      and not exists (
        select 1
        from public.lagobet_bet_selections s
        where s.bet_id = b.id
          and not exists (
            select 1
            from jsonb_array_elements(p_selections) e
            where (e ->> 'event_id')::uuid = s.event_id
              and (e ->> 'market_id')::integer = s.market_id
              and e ->> 'outcome' = s.outcome
          )
      )
    for update
  loop
    if p_result = 'won' then
      update public.lagobet_wallets
      set balance_tzs = balance_tzs + v_bet.possible_payout_tzs, updated_at = now()
      where user_id = v_user_id
      returning balance_tzs into v_balance;
      if v_balance is null then raise exception 'Wallet not found'; end if;

      insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
      values (v_user_id, 'win_credit', v_bet.possible_payout_tzs, v_balance, v_bet.id);

      v_paid := v_paid + v_bet.possible_payout_tzs;
    end if;

    update public.lagobet_bets set status = p_result, settled_at = now() where id = v_bet.id;
    v_settled := v_settled + 1;
  end loop;

  return jsonb_build_object('settled_count', v_settled, 'paid_tzs', v_paid);
end
$function$;

revoke all on function public.lagobet_admin_settle_slip_bets(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.lagobet_admin_settle_slip_bets(text, jsonb, text) to service_role;

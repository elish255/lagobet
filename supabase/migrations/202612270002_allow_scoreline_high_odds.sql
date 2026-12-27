create or replace function public.lagobet_place_bet(p_selections jsonb, p_stake_tzs numeric, p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_event_id uuid;
  v_market_id integer;
  v_market_name text;
  v_outcome text;
  v_markets jsonb;
  v_status text;
  v_home_score integer;
  v_away_score integer;
  v_price numeric(8,3);
  v_total_odds numeric(12,4) := 1;
  v_balance numeric(14,2);
  v_possible numeric(16,2);
  v_bet_id uuid;
  v_existing uuid;
  v_count integer;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_stake_tzs is null or p_stake_tzs < 500 or p_stake_tzs > 5000000 then raise exception 'Stake outside allowed limits'; end if;
  if p_idempotency_key is null then raise exception 'Idempotency key required'; end if;
  if jsonb_typeof(p_selections) <> 'array' then raise exception 'Invalid selections'; end if;
  v_count := jsonb_array_length(p_selections);
  if v_count < 1 or v_count > 20 then raise exception 'Select between 1 and 20 events'; end if;
  if (select count(distinct value ->> 'event_id') from jsonb_array_elements(p_selections)) <> v_count then raise exception 'Duplicate events are not allowed'; end if;

  select b.id into v_existing from public.lagobet_bets b where b.user_id = v_user_id and b.idempotency_key = p_idempotency_key;
  if v_existing is not null then return v_existing; end if;

  perform 1 from public.lagobet_wallets w where w.user_id = v_user_id for update;
  select w.balance_tzs into v_balance from public.lagobet_wallets w where w.user_id = v_user_id;
  if v_balance > 5000000 then raise exception 'Withdrawal required before betting'; end if;
  if v_balance is null or v_balance < p_stake_tzs then raise exception 'Insufficient balance'; end if;

  for v_item in select value from jsonb_array_elements(p_selections) loop
    v_event_id := (v_item ->> 'event_id')::uuid;
    v_market_id := (v_item ->> 'market_id')::integer;
    v_outcome := v_item ->> 'outcome';
    if v_market_id is null or v_market_id < 1 or v_market_id > 9999 or v_outcome is null or length(v_outcome) > 120 then
      raise exception 'Invalid selection';
    end if;

    select e.odds_markets, e.status,
      coalesce(e.score_override_home, e.home_score),
      coalesce(e.score_override_away, e.away_score)
    into v_markets, v_status, v_home_score, v_away_score
    from public.lagobet_events e
    where e.id = v_event_id
      and e.is_active
      and not e.is_demo
      and (e.status = 'live' or (e.status = 'open' and e.starts_at > now()))
    for update;
    if not found then raise exception 'Event is no longer available'; end if;
    if v_status = 'live' and (v_home_score is null or v_away_score is null) then
      raise exception 'Live odds are unavailable for this match';
    end if;

    select (m ->> 'odds')::numeric(8,3), m ->> 'market_name'
    into v_price, v_market_name
    from jsonb_array_elements(v_markets) m
    where (m ->> 'market_id')::integer = v_market_id
      and m ->> 'outcome' = v_outcome
    limit 1;
    if v_price is null or v_price <= 1 or v_price > 99999.99
      or (v_price > 1000 and not (
        coalesce(v_market_name, '') ~* '(correct score|exact score|final score)'
        and v_outcome ~ '^[0-9]{1,3}:[0-9]{1,3}$'
      )) then
      raise exception 'Event is no longer available';
    end if;

    if v_status = 'live' and v_home_score <> v_away_score
      and v_market_name ~* '(1x2|match result|full.?time result|winner|\y[12]\s?up\y)'
      and ((v_home_score > v_away_score and lower(v_outcome) in ('home', '1', '1 (home)'))
        or (v_home_score < v_away_score and lower(v_outcome) in ('away', '2', '2 (away)'))) then
      raise exception 'Odds are locked for the leading side';
    end if;

    if v_total_odds * v_price * p_stake_tzs > 100000000 then
      raise exception 'Potential payout exceeds limit';
    end if;
    v_total_odds := v_total_odds * v_price;
  end loop;

  v_possible := round(p_stake_tzs * v_total_odds, 2);
  if v_possible > 100000000 then raise exception 'Potential payout exceeds limit'; end if;
  insert into public.lagobet_bets (user_id, stake_tzs, total_odds, possible_payout_tzs, idempotency_key)
  values (v_user_id, p_stake_tzs, v_total_odds, v_possible, p_idempotency_key)
  returning id into v_bet_id;

  for v_item in select value from jsonb_array_elements(p_selections) loop
    v_event_id := (v_item ->> 'event_id')::uuid;
    v_market_id := (v_item ->> 'market_id')::integer;
    v_outcome := v_item ->> 'outcome';
    select e.odds_markets into v_markets from public.lagobet_events e where e.id = v_event_id;
    select (m ->> 'odds')::numeric(8,3), m ->> 'market_name'
    into v_price, v_market_name
    from jsonb_array_elements(v_markets) m
    where (m ->> 'market_id')::integer = v_market_id and m ->> 'outcome' = v_outcome
    limit 1;
    insert into public.lagobet_bet_selections (bet_id, event_id, selection, odds_at_placement, market_id, market_name, outcome)
    values (v_bet_id, v_event_id, v_outcome, v_price, v_market_id, v_market_name, v_outcome);
  end loop;

  update public.lagobet_wallets set balance_tzs = balance_tzs - p_stake_tzs, updated_at = now()
  where user_id = v_user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'bet_debit', -p_stake_tzs, v_balance, v_bet_id);
  return v_bet_id;
end;
$function$;

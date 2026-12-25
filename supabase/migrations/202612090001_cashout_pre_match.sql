-- Cash out is available for placed bets while their matches are live or not yet started.
-- Finished, closed, or inactive matches return match_closed.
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
    if not found
      or not v_event.is_active
      or not (v_event.status = 'live' or (v_event.status = 'open' and v_event.starts_at > now()))
    then
      return jsonb_build_object('available', false, 'reason', 'match_closed');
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

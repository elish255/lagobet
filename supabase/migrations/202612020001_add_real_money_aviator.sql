begin;

alter table public.lagobet_wallet_transactions drop constraint lagobet_wallet_transactions_kind_check;
alter table public.lagobet_wallet_transactions
  add constraint lagobet_wallet_transactions_kind_check
  check (kind = any (array['deposit_credit', 'bet_debit', 'win_credit', 'refund_credit', 'withdrawal_debit', 'admin_credit', 'aviator_bet_debit', 'aviator_win_credit', 'aviator_refund_credit']::text[]));

create table public.lagobet_aviator_rounds (
  id bigint generated always as identity primary key,
  server_seed text not null,
  seed_hash text not null,
  crash_point numeric(10,2) not null check (crash_point >= 1),
  starts_at timestamptz not null,
  crashes_at timestamptz not null,
  settled boolean not null default false,
  created_at timestamptz not null default now()
);
create index lagobet_aviator_rounds_crashes_at_idx on public.lagobet_aviator_rounds (crashes_at desc);
create index lagobet_aviator_rounds_unsettled_idx on public.lagobet_aviator_rounds (id) where not settled;

create table public.lagobet_aviator_bets (
  id uuid primary key default gen_random_uuid(),
  round_id bigint not null references public.lagobet_aviator_rounds(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  slot smallint not null check (slot in (1, 2)),
  stake_tzs numeric(14,2) not null check (stake_tzs > 0),
  auto_cashout numeric(10,2) check (auto_cashout is null or (auto_cashout >= 1.01 and auto_cashout <= 1000)),
  status text not null default 'active' check (status in ('active', 'won', 'lost', 'cancelled')),
  cashout_multiplier numeric(10,2),
  payout_tzs numeric(16,2),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (user_id, idempotency_key)
);
create unique index lagobet_aviator_bets_open_slot_idx on public.lagobet_aviator_bets (round_id, user_id, slot) where status <> 'cancelled';
create index lagobet_aviator_bets_round_idx on public.lagobet_aviator_bets (round_id, status);
create index lagobet_aviator_bets_user_idx on public.lagobet_aviator_bets (user_id, created_at desc);

alter table public.lagobet_aviator_rounds enable row level security;
alter table public.lagobet_aviator_bets enable row level security;
revoke all on public.lagobet_aviator_rounds from anon, authenticated;
revoke all on public.lagobet_aviator_bets from anon, authenticated;
grant select on public.lagobet_aviator_rounds, public.lagobet_aviator_bets to service_role;

create or replace function public.lagobet_aviator_multiplier_at(p_starts_at timestamptz, p_at timestamptz)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select (floor(exp(0.00006 * greatest(0, extract(epoch from (p_at - p_starts_at)) * 1000)) * 100) / 100)::numeric(10,2);
$$;

create or replace function public.lagobet_aviator_win(p_bet_id uuid, p_multiplier numeric)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bet public.lagobet_aviator_bets%rowtype;
  v_payout numeric(16,2);
  v_balance numeric(14,2);
begin
  select * into v_bet from public.lagobet_aviator_bets where id = p_bet_id and status = 'active' for update;
  if not found then return null; end if;
  v_payout := least(floor(v_bet.stake_tzs * p_multiplier), 50000000);
  update public.lagobet_aviator_bets
  set status = 'won', cashout_multiplier = p_multiplier, payout_tzs = v_payout, settled_at = clock_timestamp()
  where id = p_bet_id;
  update public.lagobet_wallets set balance_tzs = balance_tzs + v_payout, updated_at = now()
  where user_id = v_bet.user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_bet.user_id, 'aviator_win_credit', v_payout, v_balance, p_bet_id);
  return v_payout;
end;
$$;

create or replace function public.lagobet_aviator_sync()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_round public.lagobet_aviator_rounds%rowtype;
  v_bet record;
  v_mult numeric;
  v_seed text;
  v_roll numeric;
  v_crash numeric;
  v_starts timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('lagobet_aviator_round'));
  v_now := clock_timestamp();

  for v_bet in
    select b.id, b.auto_cashout, r.crash_point
    from public.lagobet_aviator_bets b
    join public.lagobet_aviator_rounds r on r.id = b.round_id
    where not r.settled and r.crashes_at <= v_now and b.status = 'active'
  loop
    if v_bet.auto_cashout is not null and v_bet.auto_cashout < v_bet.crash_point then
      perform public.lagobet_aviator_win(v_bet.id, v_bet.auto_cashout);
    else
      update public.lagobet_aviator_bets set status = 'lost', settled_at = v_now where id = v_bet.id and status = 'active';
    end if;
  end loop;
  update public.lagobet_aviator_rounds set settled = true where not settled and crashes_at <= v_now;

  select * into v_round from public.lagobet_aviator_rounds order by id desc limit 1;

  if v_round.id is not null and v_round.starts_at <= v_now and v_now < v_round.crashes_at then
    v_mult := public.lagobet_aviator_multiplier_at(v_round.starts_at, v_now);
    for v_bet in
      select id, auto_cashout from public.lagobet_aviator_bets
      where round_id = v_round.id and status = 'active' and auto_cashout is not null and auto_cashout <= v_mult
    loop
      perform public.lagobet_aviator_win(v_bet.id, v_bet.auto_cashout);
    end loop;
  end if;

  if v_round.id is null or v_now >= v_round.crashes_at + interval '3 seconds' then
    v_seed := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    v_roll := ('x' || substr(encode(sha256(convert_to('crash:' || v_seed, 'UTF8')), 'hex'), 1, 13))::bit(52)::bigint / 4503599627370496.0;
    v_crash := least(1000, greatest(1, floor((0.97 / (1 - v_roll)) * 100) / 100));
    v_starts := v_now + interval '6 seconds';
    insert into public.lagobet_aviator_rounds (server_seed, seed_hash, crash_point, starts_at, crashes_at)
    values (
      v_seed,
      encode(sha256(convert_to(v_seed, 'UTF8')), 'hex'),
      v_crash,
      v_starts,
      v_starts + make_interval(secs => ln(v_crash) / 0.00006 / 1000)
    )
    returning * into v_round;
  end if;

  return v_round.id;
end;
$$;

create or replace function public.lagobet_aviator_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_round_id bigint;
  v_round public.lagobet_aviator_rounds%rowtype;
  v_now timestamptz;
  v_phase text;
  v_result jsonb;
begin
  v_round_id := public.lagobet_aviator_sync();
  select * into v_round from public.lagobet_aviator_rounds where id = v_round_id;
  v_now := clock_timestamp();
  v_phase := case when v_now < v_round.starts_at then 'betting' when v_now < v_round.crashes_at then 'flying' else 'crashed' end;

  v_result := jsonb_build_object(
    'server_time', floor(extract(epoch from v_now) * 1000),
    'round', jsonb_build_object(
      'id', v_round.id,
      'phase', v_phase,
      'seed_hash', v_round.seed_hash,
      'starts_at', floor(extract(epoch from v_round.starts_at) * 1000),
      'crash_point', case when v_phase = 'crashed' then v_round.crash_point end,
      'server_seed', case when v_phase = 'crashed' then v_round.server_seed end
    ),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'crash_point', h.crash_point) order by h.id desc)
      from (select id, crash_point from public.lagobet_aviator_rounds where crashes_at <= v_now order by id desc limit 25) h
    ), '[]'::jsonb),
    'bets_count', (select count(*) from public.lagobet_aviator_bets where round_id = v_round.id and status <> 'cancelled'),
    'bets', coalesce((
      select jsonb_agg(row_to_json(t)::jsonb order by t.stake desc)
      from (
        select
          left(coalesce(p.username, 'mchezaji'), 1) || '***' || right(coalesce(p.username, 'mchezaji'), 1) as player,
          b.stake_tzs as stake,
          b.cashout_multiplier as multiplier,
          b.payout_tzs as payout,
          b.status
        from public.lagobet_aviator_bets b
        left join public.lagobet_profiles p on p.user_id = b.user_id
        where b.round_id = v_round.id and b.status <> 'cancelled'
        order by b.stake_tzs desc
        limit 40
      ) t
    ), '[]'::jsonb)
  );

  if v_user_id is not null then
    v_result := v_result || jsonb_build_object(
      'balance', (select balance_tzs from public.lagobet_wallets where user_id = v_user_id),
      'my_bets', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', b.id, 'slot', b.slot, 'stake', b.stake_tzs, 'auto_cashout', b.auto_cashout,
          'status', b.status, 'multiplier', b.cashout_multiplier, 'payout', b.payout_tzs
        ))
        from public.lagobet_aviator_bets b
        where b.round_id = v_round.id and b.user_id = v_user_id and b.status <> 'cancelled'
      ), '[]'::jsonb),
      'my_history', coalesce((
        select jsonb_agg(row_to_json(t)::jsonb order by t.created_at desc)
        from (
          select b.id, b.created_at, b.stake_tzs as stake, b.cashout_multiplier as multiplier, b.payout_tzs as payout, b.status, r.crash_point
          from public.lagobet_aviator_bets b
          join public.lagobet_aviator_rounds r on r.id = b.round_id
          where b.user_id = v_user_id and b.status in ('won', 'lost')
          order by b.created_at desc
          limit 20
        ) t
      ), '[]'::jsonb)
    );
  end if;

  return v_result;
end;
$$;

create or replace function public.lagobet_aviator_place_bet(p_round_id bigint, p_slot integer, p_stake_tzs numeric, p_auto_cashout numeric, p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_round public.lagobet_aviator_rounds%rowtype;
  v_balance numeric(14,2);
  v_bet_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_idempotency_key is null then raise exception 'Idempotency key required'; end if;
  if p_slot not in (1, 2) then raise exception 'Invalid slot'; end if;
  if p_stake_tzs is null or p_stake_tzs <> trunc(p_stake_tzs) or p_stake_tzs < 100 or p_stake_tzs > 500000 then raise exception 'Stake outside allowed limits'; end if;
  if p_auto_cashout is not null and (p_auto_cashout < 1.01 or p_auto_cashout > 1000) then raise exception 'Invalid auto cashout'; end if;

  select id into v_bet_id from public.lagobet_aviator_bets where user_id = v_user_id and idempotency_key = p_idempotency_key;
  if v_bet_id is not null then return v_bet_id; end if;

  select * into v_round from public.lagobet_aviator_rounds where id = p_round_id;
  if not found or clock_timestamp() >= v_round.starts_at then raise exception 'Betting closed'; end if;

  perform 1 from public.lagobet_wallets where user_id = v_user_id for update;
  select balance_tzs into v_balance from public.lagobet_wallets where user_id = v_user_id;
  if v_balance is null or v_balance < p_stake_tzs then raise exception 'Insufficient balance'; end if;

  begin
    insert into public.lagobet_aviator_bets (round_id, user_id, slot, stake_tzs, auto_cashout, idempotency_key)
    values (p_round_id, v_user_id, p_slot, p_stake_tzs, round(p_auto_cashout, 2), p_idempotency_key)
    returning id into v_bet_id;
  exception when unique_violation then
    raise exception 'Slot already used';
  end;

  update public.lagobet_wallets set balance_tzs = balance_tzs - p_stake_tzs, updated_at = now()
  where user_id = v_user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'aviator_bet_debit', -p_stake_tzs, v_balance, v_bet_id);
  return v_bet_id;
end;
$$;

create or replace function public.lagobet_aviator_cancel_bet(p_bet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_bet public.lagobet_aviator_bets%rowtype;
  v_balance numeric(14,2);
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select * into v_bet from public.lagobet_aviator_bets where id = p_bet_id and user_id = v_user_id and status = 'active' for update;
  if not found then raise exception 'Bet not found'; end if;
  if clock_timestamp() >= (select starts_at from public.lagobet_aviator_rounds where id = v_bet.round_id) then raise exception 'Betting closed'; end if;
  update public.lagobet_aviator_bets set status = 'cancelled', settled_at = clock_timestamp() where id = p_bet_id;
  update public.lagobet_wallets set balance_tzs = balance_tzs + v_bet.stake_tzs, updated_at = now()
  where user_id = v_user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'aviator_refund_credit', v_bet.stake_tzs, v_balance, p_bet_id);
end;
$$;

create or replace function public.lagobet_aviator_cash_out(p_bet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_bet public.lagobet_aviator_bets%rowtype;
  v_round public.lagobet_aviator_rounds%rowtype;
  v_now timestamptz;
  v_mult numeric;
  v_payout numeric;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select * into v_bet from public.lagobet_aviator_bets where id = p_bet_id and user_id = v_user_id for update;
  if not found then raise exception 'Bet not found'; end if;
  if v_bet.status = 'won' then
    return jsonb_build_object('multiplier', v_bet.cashout_multiplier, 'payout', v_bet.payout_tzs);
  end if;
  if v_bet.status <> 'active' then raise exception 'Round crashed'; end if;
  select * into v_round from public.lagobet_aviator_rounds where id = v_bet.round_id;
  v_now := clock_timestamp();
  if v_now < v_round.starts_at then raise exception 'Round not started'; end if;
  if v_now >= v_round.crashes_at then raise exception 'Round crashed'; end if;
  v_mult := public.lagobet_aviator_multiplier_at(v_round.starts_at, v_now);
  v_payout := public.lagobet_aviator_win(p_bet_id, v_mult);
  return jsonb_build_object('multiplier', v_mult, 'payout', v_payout);
end;
$$;

revoke all on function public.lagobet_aviator_win(uuid, numeric) from public, anon, authenticated;
revoke all on function public.lagobet_aviator_sync() from public, anon, authenticated;
revoke all on function public.lagobet_aviator_state() from public;
revoke all on function public.lagobet_aviator_place_bet(bigint, integer, numeric, numeric, uuid) from public, anon;
revoke all on function public.lagobet_aviator_cancel_bet(uuid) from public, anon;
revoke all on function public.lagobet_aviator_cash_out(uuid) from public, anon;
grant execute on function public.lagobet_aviator_state() to anon, authenticated;
grant execute on function public.lagobet_aviator_place_bet(bigint, integer, numeric, numeric, uuid) to authenticated;
grant execute on function public.lagobet_aviator_cancel_bet(uuid) to authenticated;
grant execute on function public.lagobet_aviator_cash_out(uuid) to authenticated;

commit;

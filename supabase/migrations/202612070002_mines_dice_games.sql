begin;

create table public.lagobet_dice_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stake_tzs numeric(14,2) not null check (stake_tzs > 0),
  direction text not null check (direction in ('under', 'over')),
  target numeric(5,2) not null check (target >= 2 and target <= 98),
  roll numeric(5,2) not null check (roll >= 0 and roll < 100),
  win boolean not null,
  multiplier numeric(10,2) not null,
  payout_tzs numeric(16,2) not null default 0,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index lagobet_dice_rounds_user_idx on public.lagobet_dice_rounds (user_id, created_at desc);

create table public.lagobet_mines_games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stake_tzs numeric(14,2) not null check (stake_tzs > 0),
  mines_count smallint not null check (mines_count between 1 and 24),
  mine_tiles smallint[] not null,
  revealed_tiles smallint[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'won', 'lost')),
  multiplier numeric(10,2) not null default 1,
  payout_tzs numeric(16,2),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (user_id, idempotency_key)
);
create unique index lagobet_mines_one_active_idx on public.lagobet_mines_games (user_id) where status = 'active';
create index lagobet_mines_games_user_idx on public.lagobet_mines_games (user_id, created_at desc);

alter table public.lagobet_dice_rounds enable row level security;
alter table public.lagobet_mines_games enable row level security;
revoke all on public.lagobet_dice_rounds from anon, authenticated;
revoke all on public.lagobet_mines_games from anon, authenticated;
grant select on public.lagobet_dice_rounds, public.lagobet_mines_games to service_role;

create or replace function public.lagobet_random_unit()
returns numeric
language sql
volatile
set search_path = ''
as $$
  select (('x' || substr(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'), 1, 7))::bit(28)::bigint)::numeric / 268435456;
$$;

create or replace function public.lagobet_mines_multiplier(p_mines integer, p_revealed integer)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_multiplier numeric := 0.99;
  v_index integer;
begin
  for v_index in 0..p_revealed - 1 loop
    v_multiplier := v_multiplier * (25 - v_index) / (25 - p_mines - v_index);
  end loop;
  return floor(v_multiplier * 100) / 100;
end;
$$;

create or replace function public.lagobet_mines_public(p_game public.lagobet_mines_games)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_game.id,
    'stake', p_game.stake_tzs,
    'mines', p_game.mines_count,
    'revealed', p_game.revealed_tiles,
    'multiplier', p_game.multiplier,
    'next_multiplier', case
      when p_game.status = 'active' and cardinality(p_game.revealed_tiles) < 25 - p_game.mines_count
        then public.lagobet_mines_multiplier(p_game.mines_count, cardinality(p_game.revealed_tiles) + 1)
    end,
    'status', p_game.status,
    'payout', p_game.payout_tzs,
    'mine_tiles', case when p_game.status <> 'active' then p_game.mine_tiles end,
    'balance', (select balance_tzs from public.lagobet_wallets where user_id = p_game.user_id)
  );
$$;

create or replace function public.lagobet_mines_settle_win(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.lagobet_mines_games%rowtype;
  v_balance numeric(14,2);
begin
  update public.lagobet_mines_games
  set status = 'won',
      payout_tzs = least(floor(stake_tzs * multiplier), 50000000),
      settled_at = clock_timestamp()
  where id = p_game_id
  returning * into v_game;

  update public.lagobet_wallets set balance_tzs = balance_tzs + v_game.payout_tzs, updated_at = now()
  where user_id = v_game.user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_game.user_id, 'mines_win_credit', v_game.payout_tzs, v_balance, v_game.id);

  return public.lagobet_mines_public(v_game);
end;
$$;

create or replace function public.lagobet_dice_play(p_stake_tzs numeric, p_target numeric, p_direction text, p_idempotency_key uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.lagobet_dice_rounds%rowtype;
  v_balance numeric(14,2);
  v_chance numeric;
  v_multiplier numeric(10,2);
  v_roll numeric(5,2);
  v_win boolean;
  v_payout numeric(16,2) := 0;
  v_round_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_idempotency_key is null then raise exception 'Idempotency key required'; end if;
  if p_stake_tzs is null or p_stake_tzs <> trunc(p_stake_tzs) or p_stake_tzs < 100 or p_stake_tzs > 500000 then raise exception 'Stake outside allowed limits'; end if;
  if p_target is null or p_target < 2 or p_target > 98 then raise exception 'Invalid target'; end if;
  if p_direction not in ('under', 'over') then raise exception 'Invalid direction'; end if;

  perform 1 from public.lagobet_wallets where user_id = v_user_id for update;

  select * into v_existing from public.lagobet_dice_rounds where user_id = v_user_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'roll', v_existing.roll,
      'win', v_existing.win,
      'multiplier', v_existing.multiplier,
      'payout', v_existing.payout_tzs,
      'balance', (select balance_tzs from public.lagobet_wallets where user_id = v_user_id)
    );
  end if;

  select balance_tzs into v_balance from public.lagobet_wallets where user_id = v_user_id;
  if v_balance is null or v_balance < p_stake_tzs then raise exception 'Insufficient balance'; end if;

  v_chance := case when p_direction = 'under' then p_target else 100 - p_target end;
  v_multiplier := floor(99 / v_chance * 100) / 100;
  v_roll := floor(public.lagobet_random_unit() * 10000) / 100;
  v_win := case when p_direction = 'under' then v_roll < p_target else v_roll > p_target end;

  update public.lagobet_wallets set balance_tzs = balance_tzs - p_stake_tzs, updated_at = now()
  where user_id = v_user_id returning balance_tzs into v_balance;

  insert into public.lagobet_dice_rounds (user_id, stake_tzs, direction, target, roll, win, multiplier, idempotency_key)
  values (v_user_id, p_stake_tzs, p_direction, p_target, v_roll, v_win, v_multiplier, p_idempotency_key)
  returning id into v_round_id;

  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'dice_bet_debit', -p_stake_tzs, v_balance, v_round_id);

  if v_win then
    v_payout := least(floor(p_stake_tzs * v_multiplier), 50000000);
    update public.lagobet_wallets set balance_tzs = balance_tzs + v_payout, updated_at = now()
    where user_id = v_user_id returning balance_tzs into v_balance;
    insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
    values (v_user_id, 'dice_win_credit', v_payout, v_balance, v_round_id);
    update public.lagobet_dice_rounds set payout_tzs = v_payout where id = v_round_id;
  end if;

  return jsonb_build_object('roll', v_roll, 'win', v_win, 'multiplier', v_multiplier, 'payout', v_payout, 'balance', v_balance);
end;
$$;

create or replace function public.lagobet_mines_start(p_stake_tzs numeric, p_mines integer, p_idempotency_key uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_game public.lagobet_mines_games%rowtype;
  v_balance numeric(14,2);
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_idempotency_key is null then raise exception 'Idempotency key required'; end if;
  if p_stake_tzs is null or p_stake_tzs <> trunc(p_stake_tzs) or p_stake_tzs < 100 or p_stake_tzs > 500000 then raise exception 'Stake outside allowed limits'; end if;
  if p_mines is null or p_mines < 1 or p_mines > 24 then raise exception 'Invalid mines count'; end if;

  perform 1 from public.lagobet_wallets where user_id = v_user_id for update;

  select * into v_game from public.lagobet_mines_games where user_id = v_user_id and idempotency_key = p_idempotency_key;
  if found then return public.lagobet_mines_public(v_game); end if;

  if exists (select 1 from public.lagobet_mines_games where user_id = v_user_id and status = 'active') then
    raise exception 'Game already active';
  end if;

  select balance_tzs into v_balance from public.lagobet_wallets where user_id = v_user_id;
  if v_balance is null or v_balance < p_stake_tzs then raise exception 'Insufficient balance'; end if;

  insert into public.lagobet_mines_games (user_id, stake_tzs, mines_count, mine_tiles, idempotency_key)
  values (
    v_user_id,
    p_stake_tzs,
    p_mines,
    (select array(select t from generate_series(0, 24) as t order by public.lagobet_random_unit() limit p_mines))::smallint[],
    p_idempotency_key
  )
  returning * into v_game;

  update public.lagobet_wallets set balance_tzs = balance_tzs - p_stake_tzs, updated_at = now()
  where user_id = v_user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'mines_bet_debit', -p_stake_tzs, v_balance, v_game.id);

  return public.lagobet_mines_public(v_game);
end;
$$;

create or replace function public.lagobet_mines_reveal(p_game_id uuid, p_tile integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_game public.lagobet_mines_games%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_tile is null or p_tile < 0 or p_tile > 24 then raise exception 'Invalid tile'; end if;

  select * into v_game from public.lagobet_mines_games where id = p_game_id and user_id = v_user_id for update;
  if not found then raise exception 'Game not found'; end if;
  if v_game.status <> 'active' then raise exception 'Game finished'; end if;
  if p_tile = any(v_game.revealed_tiles) then raise exception 'Tile already revealed'; end if;

  if p_tile = any(v_game.mine_tiles) then
    update public.lagobet_mines_games
    set status = 'lost',
        multiplier = 0,
        payout_tzs = 0,
        revealed_tiles = revealed_tiles || p_tile::smallint,
        settled_at = clock_timestamp()
    where id = p_game_id
    returning * into v_game;
    return public.lagobet_mines_public(v_game);
  end if;

  update public.lagobet_mines_games
  set revealed_tiles = revealed_tiles || p_tile::smallint,
      multiplier = public.lagobet_mines_multiplier(mines_count, cardinality(revealed_tiles) + 1)
  where id = p_game_id
  returning * into v_game;

  if cardinality(v_game.revealed_tiles) = 25 - v_game.mines_count then
    return public.lagobet_mines_settle_win(p_game_id);
  end if;

  return public.lagobet_mines_public(v_game);
end;
$$;

create or replace function public.lagobet_mines_cash_out(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_game public.lagobet_mines_games%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_game from public.lagobet_mines_games where id = p_game_id and user_id = v_user_id for update;
  if not found then raise exception 'Game not found'; end if;
  if v_game.status <> 'active' then raise exception 'Game finished'; end if;
  if cardinality(v_game.revealed_tiles) < 1 then raise exception 'Reveal a tile first'; end if;

  return public.lagobet_mines_settle_win(p_game_id);
end;
$$;

create or replace function public.lagobet_mines_active()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.lagobet_mines_games%rowtype;
begin
  if auth.uid() is null then return null; end if;

  select * into v_game from public.lagobet_mines_games where user_id = auth.uid() and status = 'active';
  if not found then return null; end if;

  return public.lagobet_mines_public(v_game);
end;
$$;

revoke all on function public.lagobet_random_unit() from public, anon, authenticated;
revoke all on function public.lagobet_mines_multiplier(integer, integer) from public, anon, authenticated;
revoke all on function public.lagobet_mines_public(public.lagobet_mines_games) from public, anon, authenticated;
revoke all on function public.lagobet_mines_settle_win(uuid) from public, anon, authenticated;
revoke all on function public.lagobet_dice_play(numeric, numeric, text, uuid) from public, anon;
revoke all on function public.lagobet_mines_start(numeric, integer, uuid) from public, anon;
revoke all on function public.lagobet_mines_reveal(uuid, integer) from public, anon;
revoke all on function public.lagobet_mines_cash_out(uuid) from public, anon;
revoke all on function public.lagobet_mines_active() from public, anon;
grant execute on function public.lagobet_dice_play(numeric, numeric, text, uuid) to authenticated;
grant execute on function public.lagobet_mines_start(numeric, integer, uuid) to authenticated;
grant execute on function public.lagobet_mines_reveal(uuid, integer) to authenticated;
grant execute on function public.lagobet_mines_cash_out(uuid) to authenticated;
grant execute on function public.lagobet_mines_active() to authenticated;

commit;

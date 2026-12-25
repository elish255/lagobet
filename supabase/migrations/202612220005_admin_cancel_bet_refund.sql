begin;

create or replace function public.lagobet_admin_cancel_bet(p_admin_id uuid, p_bet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_bet public.lagobet_bets%rowtype;
  v_balance numeric(14,2);
begin
  if not exists (select 1 from public.lagobet_admins a where a.user_id = p_admin_id) then
    raise exception 'Admin required';
  end if;

  select * into v_bet
  from public.lagobet_bets b
  where b.id = p_bet_id
  for update;

  if not found then raise exception 'Bet not found'; end if;
  if v_bet.status <> 'placed' or v_bet.cashed_out_at is not null then
    raise exception 'Bet not open';
  end if;

  perform 1
  from public.lagobet_wallets w
  where w.user_id = v_bet.user_id
  for update;

  update public.lagobet_wallets
  set balance_tzs = balance_tzs + v_bet.stake_tzs,
      updated_at = now()
  where user_id = v_bet.user_id
  returning balance_tzs into v_balance;
  if v_balance is null then raise exception 'Wallet not found'; end if;

  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_bet.user_id, 'refund_credit', v_bet.stake_tzs, v_balance, v_bet.id);

  update public.lagobet_bets
  set status = 'void',
      settled_at = now(),
      possible_payout_tzs = v_bet.stake_tzs
  where id = v_bet.id;

  update public.lagobet_bet_selections
  set result = 'void', result_updated_at = now()
  where bet_id = v_bet.id;

  insert into public.lagobet_admin_audit_log (admin_id, target_user_id, reference_id, action, details)
  values (
    p_admin_id,
    v_bet.user_id,
    v_bet.id,
    'bet_cancelled',
    jsonb_build_object('refunded_tzs', v_bet.stake_tzs)
  );

  return jsonb_build_object('status', 'void', 'refunded_tzs', v_bet.stake_tzs);
end
$function$;

revoke all on function public.lagobet_admin_cancel_bet(uuid, uuid) from public, anon, authenticated;
grant execute on function public.lagobet_admin_cancel_bet(uuid, uuid) to service_role;

commit;

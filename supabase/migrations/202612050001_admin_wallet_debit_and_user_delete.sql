begin;

alter table public.lagobet_wallet_transactions drop constraint lagobet_wallet_transactions_kind_check;
alter table public.lagobet_wallet_transactions
  add constraint lagobet_wallet_transactions_kind_check
  check (kind = any (array['deposit_credit', 'bet_debit', 'win_credit', 'refund_credit', 'withdrawal_debit', 'admin_credit', 'admin_debit', 'aviator_bet_debit', 'aviator_win_credit', 'aviator_refund_credit']::text[]));

alter table public.lagobet_admin_wallet_adjustments
  add column direction text not null default 'credit' check (direction in ('credit', 'debit'));

create or replace function public.lagobet_admin_debit_wallet(p_admin_id uuid, p_user_id uuid, p_amount_tzs numeric, p_reason text, p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adjustment_id uuid;
  v_existing public.lagobet_admin_wallet_adjustments%rowtype;
  v_balance numeric(14,2);
begin
  if not exists (select 1 from public.lagobet_admins where user_id = p_admin_id) then raise exception 'Administrator access required'; end if;
  if p_admin_id is null or p_user_id is null or p_idempotency_key is null then raise exception 'Required fields missing'; end if;
  if p_amount_tzs is null or p_amount_tzs <= 0 or p_amount_tzs > 5000000 or p_amount_tzs <> trunc(p_amount_tzs) then raise exception 'Amount outside allowed limits'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 or length(p_reason) > 250 then raise exception 'A valid adjustment reason is required'; end if;

  insert into public.lagobet_admin_wallet_adjustments (idempotency_key, admin_id, user_id, amount_tzs, reason, direction)
  values (p_idempotency_key, p_admin_id, p_user_id, p_amount_tzs, trim(p_reason), 'debit')
  on conflict (idempotency_key) do nothing
  returning id into v_adjustment_id;
  if v_adjustment_id is null then
    select * into v_existing from public.lagobet_admin_wallet_adjustments where idempotency_key = p_idempotency_key;
    if v_existing.admin_id <> p_admin_id or v_existing.user_id <> p_user_id or v_existing.amount_tzs <> p_amount_tzs or v_existing.reason <> trim(p_reason) or v_existing.direction <> 'debit' then
      raise exception 'Idempotency key already used for a different adjustment';
    end if;
    return v_existing.id;
  end if;

  select balance_tzs into v_balance from public.lagobet_wallets where user_id = p_user_id for update;
  if v_balance is null or v_balance < p_amount_tzs then raise exception 'Insufficient balance'; end if;

  update public.lagobet_wallets set balance_tzs = balance_tzs - p_amount_tzs, updated_at = now()
  where user_id = p_user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (p_user_id, 'admin_debit', -p_amount_tzs, v_balance, v_adjustment_id);
  insert into public.lagobet_admin_audit_log (admin_id, action, target_user_id, reference_id, details)
  values (p_admin_id, 'wallet_debit', p_user_id, v_adjustment_id, jsonb_build_object('amount_tzs', p_amount_tzs, 'reason', trim(p_reason)));
  return v_adjustment_id;
end;
$$;

revoke all on function public.lagobet_admin_debit_wallet(uuid, uuid, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.lagobet_admin_debit_wallet(uuid, uuid, numeric, text, uuid) to service_role;

commit;

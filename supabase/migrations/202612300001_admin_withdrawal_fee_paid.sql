begin;

alter table public.lagobet_withdrawal_fee_payments
  add column if not exists withdrawal_amount_tzs bigint,
  add column if not exists withdrawal_phone text,
  add column if not exists withdrawal_provider text,
  add column if not exists recipient_name text,
  add column if not exists withdrawal_id uuid references public.lagobet_withdrawals(id),
  add column if not exists paid_by uuid,
  add column if not exists paid_at timestamptz;

alter table public.lagobet_withdrawals
  add column if not exists paid_acknowledged_at timestamptz;

update public.lagobet_withdrawals
set paid_acknowledged_at = coalesce(updated_at, created_at, now())
where status = 'paid' and paid_acknowledged_at is null;

create index if not exists lagobet_withdrawal_fee_payments_status_created_idx
  on public.lagobet_withdrawal_fee_payments (status, created_at desc);

create unique index if not exists lagobet_withdrawal_fee_payments_withdrawal_id_key
  on public.lagobet_withdrawal_fee_payments (withdrawal_id)
  where withdrawal_id is not null;

create or replace function public.lagobet_admin_mark_withdrawal_fee_paid(p_id uuid, p_admin_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_payment public.lagobet_withdrawal_fee_payments%rowtype;
begin
  if not exists (select 1 from public.lagobet_admins where user_id = p_admin_id) then
    raise exception 'Administrator access required';
  end if;

  select * into v_payment
  from public.lagobet_withdrawal_fee_payments
  where id = p_id
  for update;

  if not found or v_payment.status not in ('pending', 'processing') then
    return false;
  end if;

  update public.lagobet_withdrawal_fee_payments
  set status = 'paid', provider_status = 'admin_paid', paid_by = p_admin_id,
      paid_at = now(), updated_at = now()
  where id = p_id;

  insert into public.lagobet_admin_audit_log (admin_id, action, target_user_id, reference_id, details)
  values (
    p_admin_id,
    'withdrawal_fee_paid',
    v_payment.user_id,
    p_id,
    jsonb_build_object(
      'fee_amount_tzs', v_payment.amount_tzs,
      'withdrawal_amount_tzs', v_payment.withdrawal_amount_tzs,
      'provider_reference', v_payment.provider_reference
    )
  );

  return true;
end;
$function$;

revoke all on function public.lagobet_admin_mark_withdrawal_fee_paid(uuid, uuid) from public, anon, authenticated;
grant execute on function public.lagobet_admin_mark_withdrawal_fee_paid(uuid, uuid) to service_role;

create or replace function public.lagobet_request_with_paid_fee(
  p_fee_payment_id uuid,
  p_amount_tzs numeric,
  p_phone text,
  p_provider text,
  p_recipient_name text,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_fee public.lagobet_withdrawal_fee_payments%rowtype;
  v_withdrawal_id uuid;
  v_normalized_name text := trim(regexp_replace(coalesce(p_recipient_name, ''), '[[:space:]]+', ' ', 'g'));
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_fee
  from public.lagobet_withdrawal_fee_payments
  where id = p_fee_payment_id and user_id = v_user_id
  for update;

  if not found or v_fee.status <> 'paid' then
    raise exception 'Paid withdrawal fee required';
  end if;

  if v_fee.withdrawal_amount_tzs is null
     or v_fee.withdrawal_amount_tzs <> p_amount_tzs
     or v_fee.withdrawal_phone is distinct from p_phone
     or v_fee.withdrawal_provider is distinct from p_provider
     or v_fee.recipient_name is distinct from v_normalized_name then
    raise exception 'Withdrawal details do not match the paid fee';
  end if;

  if v_fee.withdrawal_id is not null then
    select id into v_withdrawal_id
    from public.lagobet_withdrawals
    where id = v_fee.withdrawal_id
      and user_id = v_user_id
      and idempotency_key = p_idempotency_key;
    if v_withdrawal_id is not null then
      return v_withdrawal_id;
    end if;
    raise exception 'Withdrawal fee already used';
  end if;

  v_withdrawal_id := public.lagobet_request_withdrawal(
    p_amount_tzs,
    p_phone,
    p_provider,
    v_normalized_name,
    p_idempotency_key
  );

  update public.lagobet_withdrawal_fee_payments
  set withdrawal_id = v_withdrawal_id, updated_at = now()
  where id = p_fee_payment_id and user_id = v_user_id and status = 'paid' and withdrawal_id is null;

  if not found then
    raise exception 'Withdrawal fee already used';
  end if;

  return v_withdrawal_id;
end;
$function$;

revoke all on function public.lagobet_request_withdrawal(numeric, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.lagobet_request_with_paid_fee(uuid, numeric, text, text, text, uuid) from public, anon;
grant execute on function public.lagobet_request_with_paid_fee(uuid, numeric, text, text, text, uuid) to authenticated;

commit;

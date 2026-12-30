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

  if v_fee.withdrawal_amount_tzs is not null then
    if v_fee.withdrawal_amount_tzs <> p_amount_tzs
       or v_fee.withdrawal_phone is distinct from p_phone
       or v_fee.withdrawal_provider is distinct from p_provider
       or v_fee.recipient_name is distinct from v_normalized_name then
      raise exception 'Withdrawal details do not match the paid fee';
    end if;
  elsif v_fee.withdrawal_phone is not null
     or v_fee.withdrawal_provider is not null
     or v_fee.recipient_name is not null then
    raise exception 'Withdrawal details are incomplete';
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

revoke all on function public.lagobet_request_with_paid_fee(uuid, numeric, text, text, text, uuid) from public, anon;
grant execute on function public.lagobet_request_with_paid_fee(uuid, numeric, text, text, text, uuid) to authenticated;

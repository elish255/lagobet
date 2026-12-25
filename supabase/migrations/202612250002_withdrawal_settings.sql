insert into public.lagobet_settings (key, value) values
  ('withdrawal_settings', '{"min_tzs":200000,"max_tzs":5000000,"tiers":[{"name":"Kiwango cha 1","amount_tzs":200000},{"name":"Kiwango cha 2","amount_tzs":500000},{"name":"Kiwango cha 3","amount_tzs":1000000},{"name":"Kiwango cha 4","amount_tzs":2000000},{"name":"Kiwango cha 5","amount_tzs":5000000}]}'::jsonb)
on conflict (key) do nothing;

-- Keep the database-side wallet transaction in sync with the admin-configured limits and tiers.
create or replace function public.lagobet_request_withdrawal(p_amount_tzs numeric, p_phone text, p_provider text, p_recipient_name text, p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_balance numeric(14,2);
  v_id uuid;
  v_existing uuid;
  v_external_id text;
  v_settings jsonb;
  v_min numeric := 200000;
  v_max numeric := 5000000;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select value into v_settings from public.lagobet_settings where key = 'withdrawal_settings';
  if v_settings is not null then
    v_min := coalesce((v_settings ->> 'min_tzs')::numeric, v_min);
    v_max := coalesce((v_settings ->> 'max_tzs')::numeric, v_max);
  end if;
  if p_amount_tzs is null or p_amount_tzs < v_min or p_amount_tzs > v_max then raise exception 'Amount outside allowed limits'; end if;
  if p_amount_tzs <> trunc(p_amount_tzs) then raise exception 'Amount must be a whole TZS amount'; end if;
  if v_settings is not null and not exists (select 1 from jsonb_array_elements(coalesce(v_settings -> 'tiers', '[]'::jsonb)) tier where (tier ->> 'amount_tzs')::numeric = p_amount_tzs) then raise exception 'Amount is not an available withdrawal tier'; end if;
  if p_idempotency_key is null then raise exception 'Idempotency key required'; end if;
  if p_provider not in ('Tigo', 'Airtel', 'Halopesa', 'Azampesa', 'Mpesa') then raise exception 'Invalid provider'; end if;
  if p_phone !~ '^0[67][0-9]{8}$' then raise exception 'Invalid phone'; end if;
  if length(trim(coalesce(p_recipient_name, ''))) < 2 or length(p_recipient_name) > 100 then raise exception 'Invalid recipient name'; end if;

  select w.id into v_existing from public.lagobet_withdrawals w where w.user_id = v_user_id and w.idempotency_key = p_idempotency_key;
  if v_existing is not null then return v_existing; end if;

  perform 1 from public.lagobet_wallets w where w.user_id = v_user_id for update;
  select w.balance_tzs into v_balance from public.lagobet_wallets w where w.user_id = v_user_id;
  if v_balance is null or v_balance < p_amount_tzs then raise exception 'Insufficient balance'; end if;

  v_external_id := 'LW' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 28);
  insert into public.lagobet_withdrawals (user_id, amount_tzs, phone, provider, recipient_name, external_id, idempotency_key, status)
  values (v_user_id, p_amount_tzs, p_phone, p_provider, trim(p_recipient_name), v_external_id, p_idempotency_key, 'pending_admin')
  returning id into v_id;

  update public.lagobet_wallets set balance_tzs = balance_tzs - p_amount_tzs, updated_at = now()
  where user_id = v_user_id returning balance_tzs into v_balance;
  insert into public.lagobet_wallet_transactions (user_id, kind, delta_tzs, balance_after_tzs, reference_id)
  values (v_user_id, 'withdrawal_debit', -p_amount_tzs, v_balance, v_id);
  return v_id;
end;
$function$;

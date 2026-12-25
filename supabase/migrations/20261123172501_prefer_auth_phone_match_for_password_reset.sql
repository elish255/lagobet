create or replace function public.lagobet_create_password_reset_challenge(
  p_phone_e164 text,
  p_phone_local text,
  p_phone_hash text,
  p_otp_hash text,
  p_expires_at timestamp with time zone
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_ids uuid[];
  v_user_id uuid;
  v_phone_e164_digits text := regexp_replace(coalesce(p_phone_e164, ''), '[^0-9]', '', 'g');
  v_phone_local_digits text := regexp_replace(coalesce(p_phone_local, ''), '[^0-9]', '', 'g');
  v_phone_candidates text[];
begin
  if p_phone_hash is null or p_phone_hash !~ '^[a-f0-9]{64}$'
     or p_otp_hash is null or p_otp_hash !~ '^[a-f0-9]{64}$'
     or p_phone_e164 is null or p_phone_e164 !~ '^\+255[67][0-9]{8}$'
     or p_phone_local is null or p_phone_local !~ '^0[67][0-9]{8}$'
     or p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '15 minutes' then
    raise exception 'Invalid reset challenge';
  end if;

  v_phone_candidates := array[
    v_phone_e164_digits,
    v_phone_local_digits,
    '255' || substring(v_phone_local_digits from 2)
  ];

  perform pg_advisory_xact_lock(hashtextextended('reset:' || p_phone_hash, 0));
  select array_agg(matches.id) into v_user_ids
  from (
    select u.id
    from auth.users as u
    where regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') = any(v_phone_candidates)
    limit 2
  ) as matches;

  if coalesce(array_length(v_user_ids, 1), 0) = 0 then
    select array_agg(matches.id) into v_user_ids
    from (
      select u.id
      from auth.users as u
      where u.phone is null
        and regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g') = any(v_phone_candidates)
      limit 2
    ) as matches;
  end if;

  if coalesce(array_length(v_user_ids, 1), 0) <> 1 then return false; end if;
  v_user_id := v_user_ids[1];

  insert into public.lagobet_password_reset_challenges (phone_hash, user_id, otp_hash, expires_at, attempts, consumed_at, created_at)
  values (p_phone_hash, v_user_id, p_otp_hash, p_expires_at, 0, null, now())
  on conflict (phone_hash) do update set
    user_id = excluded.user_id,
    otp_hash = excluded.otp_hash,
    expires_at = excluded.expires_at,
    attempts = 0,
    consumed_at = null,
    created_at = now();
  return true;
end;
$function$;

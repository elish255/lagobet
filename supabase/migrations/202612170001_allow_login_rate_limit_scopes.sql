CREATE OR REPLACE FUNCTION public.lagobet_consume_rate_limit(p_scope text, p_subject_hash text, p_limit integer, p_window_seconds integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer;
begin
  if p_scope not in ('signup', 'login-ip', 'login-phone', 'admin-bootstrap', 'reset-send-ip', 'reset-send-phone', 'reset-verify-ip', 'reset-verify-phone', 'booking-create', 'booking-load')
     or p_subject_hash !~ '^[a-f0-9]{64}$'
     or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'Invalid rate limit request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_scope || ':' || p_subject_hash, 0));
  delete from public.lagobet_rate_limit_attempts where created_at < now() - interval '24 hours';
  select count(*) into v_count
  from public.lagobet_rate_limit_attempts
  where scope = p_scope and subject_hash = p_subject_hash
    and created_at > now() - make_interval(secs => p_window_seconds);
  if v_count >= p_limit then return false; end if;
  insert into public.lagobet_rate_limit_attempts (scope, subject_hash) values (p_scope, p_subject_hash);
  return true;
end;
$function$;

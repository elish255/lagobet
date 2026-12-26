alter table public.lagobet_withdrawals drop constraint if exists lagobet_withdrawals_status_check;
alter table public.lagobet_withdrawals add constraint lagobet_withdrawals_status_check check (status = any (array['requesting'::text, 'pending_admin'::text, 'pending'::text, 'processing'::text, 'awaiting_approval'::text, 'approved'::text, 'paid'::text, 'failed'::text, 'rejected'::text]));

create or replace function public.lagobet_admin_claim_withdrawal(p_id uuid, p_admin_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_withdrawal public.lagobet_withdrawals%rowtype;
begin
  if not exists (select 1 from public.lagobet_admins where user_id = p_admin_id) then raise exception 'Administrator access required'; end if;
  select * into v_withdrawal from public.lagobet_withdrawals where id = p_id for update;
  if not found or v_withdrawal.status <> 'pending_admin' or v_withdrawal.provider_uuid is not null then return false; end if;
  update public.lagobet_withdrawals set status = 'approved', updated_at = now() where id = p_id;
  insert into public.lagobet_admin_audit_log (admin_id, action, target_user_id, reference_id, details)
  values (p_admin_id, 'withdrawal_approved', v_withdrawal.user_id, p_id, jsonb_build_object('amount_tzs', v_withdrawal.amount_tzs));
  return true;
end;
$function$;

create or replace function public.lagobet_admin_mark_withdrawal_paid(p_id uuid, p_admin_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_withdrawal public.lagobet_withdrawals%rowtype;
begin
  if not exists (select 1 from public.lagobet_admins where user_id = p_admin_id) then raise exception 'Administrator access required'; end if;
  select * into v_withdrawal from public.lagobet_withdrawals where id = p_id for update;
  if not found or v_withdrawal.status <> 'approved' then return false; end if;
  update public.lagobet_withdrawals set status = 'paid', updated_at = now() where id = p_id;
  insert into public.lagobet_admin_audit_log (admin_id, action, target_user_id, reference_id, details)
  values (p_admin_id, 'withdrawal_paid', v_withdrawal.user_id, p_id, jsonb_build_object('amount_tzs', v_withdrawal.amount_tzs));
  return true;
end;
$function$;

revoke all on function public.lagobet_admin_claim_withdrawal(uuid, uuid) from public, anon, authenticated;
grant execute on function public.lagobet_admin_claim_withdrawal(uuid, uuid) to service_role;
revoke all on function public.lagobet_admin_mark_withdrawal_paid(uuid, uuid) from public, anon, authenticated;
grant execute on function public.lagobet_admin_mark_withdrawal_paid(uuid, uuid) to service_role;

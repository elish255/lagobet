begin;
alter table public.lagobet_profiles add column if not exists sms_opt_out boolean not null default false;
alter table public.lagobet_profiles add column if not exists sms_opt_out_at timestamptz;
grant select (sms_opt_out, sms_opt_out_at) on public.lagobet_profiles to authenticated;
grant select, update (sms_opt_out, sms_opt_out_at) on public.lagobet_profiles to service_role;
commit;

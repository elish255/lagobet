begin;

alter table public.lagobet_admin_slips
  add column if not exists booking_code text;

create unique index if not exists lagobet_admin_slips_booking_code_key
  on public.lagobet_admin_slips (booking_code)
  where booking_code is not null;

commit;

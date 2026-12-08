alter table public.lagobet_withdrawals drop constraint if exists lagobet_withdrawals_status_check;
alter table public.lagobet_withdrawals add constraint lagobet_withdrawals_status_check check (status = any (array['requesting'::text, 'pending_admin'::text, 'pending'::text, 'processing'::text, 'awaiting_approval'::text, 'paid'::text, 'failed'::text, 'rejected'::text]));

-- Withdrawal stage labels and displayed amounts are stored in lagobet_settings.
-- This migration documents the setting key; no additional table is required.
insert into public.lagobet_settings (key, value)
values ('withdrawal_stages', jsonb_build_object(
  'premium', jsonb_build_object('label', 'PREMIUM', 'amount_tzs', 0),
  'vip', jsonb_build_object('label', 'VIP', 'amount_tzs', 0),
  'tax', jsonb_build_object('label', 'TAX', 'amount_tzs', 0)
))
on conflict (key) do nothing;

alter table public.lagobet_profiles
  add column if not exists sms_marketing_consent_at timestamptz;

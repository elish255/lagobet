begin;

alter table public.lagobet_deposits
  drop constraint if exists lagobet_deposits_provider_check;

alter table public.lagobet_deposits
  add constraint lagobet_deposits_provider_check
  check (provider in ('dalipay', 'splashpay', 'noripesa', 'settlopay'));

alter table public.lagobet_withdrawal_fee_payments
  add column if not exists merchant_reference text;

create unique index if not exists lagobet_withdrawal_fee_payments_merchant_reference_key
  on public.lagobet_withdrawal_fee_payments (merchant_reference)
  where merchant_reference is not null;

commit;

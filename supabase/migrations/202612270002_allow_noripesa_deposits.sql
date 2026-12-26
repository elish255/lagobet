alter table public.lagobet_deposits drop constraint if exists lagobet_deposits_provider_check;
alter table public.lagobet_deposits add constraint lagobet_deposits_provider_check check (provider in ('dalipay', 'splashpay', 'noripesa'));

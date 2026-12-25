begin;

create table if not exists public.lagobet_withdrawal_fee_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_tzs bigint not null check (amount_tzs > 0),
  phone text not null check (phone ~ '^0[67][0-9]{8}$'),
  provider text not null default 'splashpay',
  provider_reference text not null unique,
  provider_status text,
  idempotency_key uuid not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

alter table public.lagobet_withdrawal_fee_payments enable row level security;
revoke all on public.lagobet_withdrawal_fee_payments from anon, authenticated;

grant all on public.lagobet_withdrawal_fee_payments to service_role;

commit;

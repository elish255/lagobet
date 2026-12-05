create table if not exists public.lagobet_booking_codes (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  selections jsonb not null check (jsonb_typeof(selections) = 'array' and jsonb_array_length(selections) between 1 and 20),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists lagobet_booking_codes_user_id_idx on public.lagobet_booking_codes (user_id);

alter table public.lagobet_booking_codes enable row level security;

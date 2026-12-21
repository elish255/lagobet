create table if not exists public.lagobet_admin_slips (
  id uuid primary key default gen_random_uuid(),
  selections jsonb not null check (jsonb_typeof(selections) = 'array' and jsonb_array_length(selections) between 1 and 20),
  created_by uuid references auth.users (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists lagobet_admin_slips_active_idx on public.lagobet_admin_slips (is_active, created_at desc);

alter table public.lagobet_admin_slips enable row level security;

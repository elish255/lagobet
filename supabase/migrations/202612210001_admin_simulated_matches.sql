create table if not exists public.lagobet_admin_simulated_matches (
  id uuid primary key default gen_random_uuid(),
  home_team text not null check (length(trim(home_team)) between 1 and 100),
  away_team text not null check (length(trim(away_team)) between 1 and 100),
  competition text not null default 'Mechi za majaribio',
  starts_at timestamptz not null,
  first_half_home integer not null default 0 check (first_half_home between 0 and 99),
  first_half_away integer not null default 0 check (first_half_away between 0 and 99),
  goal_team text check (goal_team in ('home','away')),
  goal_minute integer check (goal_minute between 1 and 45),
  full_time_home integer not null check (full_time_home between 0 and 99),
  full_time_away integer not null check (full_time_away between 0 and 99),
  status text not null default 'scheduled' check (status in ('scheduled','live','finished','cancelled')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.lagobet_admin_simulated_matches enable row level security;
-- No public or authenticated direct access: all access is through server-side admin routes.

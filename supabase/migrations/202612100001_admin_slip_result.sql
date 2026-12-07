alter table public.lagobet_admin_slips
  add column if not exists result text not null default 'pending' check (result in ('pending', 'won', 'lost')),
  add column if not exists result_updated_at timestamptz;

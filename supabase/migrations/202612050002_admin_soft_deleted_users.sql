begin;

create table public.lagobet_deleted_users (
  user_id uuid primary key,
  deleted_by uuid not null,
  deleted_at timestamptz not null default now()
);

alter table public.lagobet_deleted_users enable row level security;
revoke all on public.lagobet_deleted_users from anon, authenticated;

commit;

create table if not exists public.lagobet_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.lagobet_settings enable row level security;

insert into public.lagobet_settings (key, value) values
  ('deposit_limits', '{"min_tzs": 25000, "max_tzs": 5000000}'::jsonb),
  ('aviator_sounds', '{"fly_url": null, "crash_url": null}'::jsonb)
on conflict (key) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lagobet-sounds', 'lagobet-sounds', true, 3145728, array['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/aac', 'audio/mp4', 'audio/x-m4a'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

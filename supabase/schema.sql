begin;

create table if not exists public.manstone_gallery (
  id uuid primary key,
  batch_id uuid not null,
  category text not null,
  title_en text not null,
  title_ar text not null,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 8388608),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists manstone_gallery_batch on public.manstone_gallery(batch_id);
create index if not exists manstone_gallery_published on public.manstone_gallery(created_at desc, id) where published;

create table if not exists public.manstone_hidden_seed (id text primary key);
create table if not exists public.manstone_quotes (
  id uuid primary key,
  name text not null,
  address text not null,
  phone text not null,
  email text not null,
  description text not null,
  created_at timestamptz not null default now(),
  email_status text not null default 'pending'
);
create index if not exists manstone_quotes_created on public.manstone_quotes(created_at desc);

create table if not exists public.manstone_sessions (
  id text primary key,
  expires_at timestamptz not null
);
create index if not exists manstone_sessions_expiry on public.manstone_sessions(expires_at);
create table if not exists public.manstone_rate_limits (
  id text primary key,
  count integer not null,
  started_at timestamptz not null
);

drop function if exists public.manstone_use_limit(text, integer);
create or replace function public.manstone_use_limit(attempt_id text, max_count integer, window_seconds integer default 60)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare used_count integer;
begin
  insert into public.manstone_rate_limits as limits (id, count, started_at)
  values (attempt_id, 1, now())
  on conflict (id) do update set
    count = case when limits.started_at <= now() - make_interval(secs => window_seconds) then 1 else least(limits.count + 1, max_count + 1) end,
    started_at = case when limits.started_at <= now() - make_interval(secs => window_seconds) then now() else limits.started_at end
  returning count into used_count;
  return used_count <= max_count;
end;
$$;

alter table public.manstone_gallery enable row level security;
alter table public.manstone_hidden_seed enable row level security;
alter table public.manstone_quotes enable row level security;
alter table public.manstone_sessions enable row level security;
alter table public.manstone_rate_limits enable row level security;

revoke all on public.manstone_gallery, public.manstone_hidden_seed, public.manstone_quotes,
  public.manstone_sessions, public.manstone_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.manstone_gallery, public.manstone_hidden_seed,
  public.manstone_quotes, public.manstone_sessions, public.manstone_rate_limits to service_role;
revoke all on function public.manstone_use_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.manstone_use_limit(text, integer, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('manstone-gallery', 'manstone-gallery', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

commit;

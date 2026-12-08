create table if not exists public.trips (
  id text primary key,
  join_code text unique not null,
  name text not null,
  currency text not null default 'INR',
  is_closed boolean not null default false,
  members jsonb not null default '[]'::jsonb,
  stops jsonb not null default '[]'::jsonb,
  expenses jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.trips enable row level security;

create policy "Allow public read/write for hackathon demo trips"
  on public.trips
  for all
  using (true)
  with check (true);

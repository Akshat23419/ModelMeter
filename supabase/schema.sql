-- ModelMeter Day 5 storage (Supabase / Postgres).
-- Run once in the Supabase SQL editor, then set SUPABASE_URL and
-- SUPABASE_SERVICE_ROLE_KEY in the deployment environment.
-- The app talks to these tables only from server routes with the
-- service-role key; row-level security stays on with no public
-- policies, so anon/public keys can read nothing — leads in
-- particular are never publicly readable.

create table if not exists public.leads (
  id uuid primary key,
  email text not null,
  company text,
  role text,
  spend_band text,
  intent text not null default 'report',
  report_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.leads enable row level security;
alter table public.reports enable row level security;
-- No policies on purpose: only the service role (server-side) can
-- read or write. Public report pages are rendered by the server.

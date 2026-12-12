-- One private workspace. All reads and writes go through the authenticated server.
create table public.careerly (
  name text primary key,
  revision integer not null default 0,
  payload jsonb not null
);
alter table public.careerly enable row level security;
revoke all on public.careerly from public, anon, authenticated;
grant select,insert,update on public.careerly to service_role;

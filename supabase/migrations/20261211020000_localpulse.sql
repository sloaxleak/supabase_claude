create schema private;
revoke all on schema private from public, anon, authenticated;
revoke create on schema public from public, anon, authenticated;

alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;

create table public.zones (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{0,31}$'),
  name text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  radius_meters integer not null check (radius_meters >= 500),
  is_active boolean not null default true
);

create table public.services (
  id text primary key,
  slug text not null unique check (slug ~ '^[a-z][a-z0-9-]{0,31}$'),
  name text not null,
  icon text not null,
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  report_window_minutes integer not null check (report_window_minutes > 0),
  is_active boolean not null default true,
  sort_order integer not null unique check (sort_order > 0)
);

create table public.zone_updates (
  zone_id text not null references public.zones(id),
  service_id text not null references public.services(id),
  revision bigint not null default 0 check (revision >= 0),
  primary key (zone_id, service_id)
);

create table private.reports (
  id uuid primary key default gen_random_uuid(),
  zone_id text not null references public.zones(id),
  service_id text not null references public.services(id),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null,
  resolved_at timestamptz check (resolved_at >= created_at),
  unique (reporter_id, zone_id, service_id)
);
create index reports_active_lookup
  on private.reports (zone_id, service_id, created_at desc)
  where resolved_at is null;

create table private.submission_limits (
  reporter_id uuid primary key references auth.users(id) on delete cascade,
  activations timestamptz[] not null default '{}' check (cardinality(activations) <= 10)
);

alter table public.zones enable row level security;
alter table public.services enable row level security;
alter table public.zone_updates enable row level security;
alter table private.reports enable row level security;
alter table private.submission_limits enable row level security;

revoke all on public.zones, public.services, public.zone_updates,
  private.reports, private.submission_limits from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.zones, public.services, public.zone_updates to anon, authenticated;

create policy read_active_zones on public.zones
  for select to anon, authenticated using (is_active);
create policy read_active_services on public.services
  for select to anon, authenticated using (is_active);
create policy read_active_zone_updates on public.zone_updates
  for select to anon, authenticated using (
    exists (select 1 from public.zones z where z.id = zone_id and z.is_active)
    and exists (select 1 from public.services s where s.id = service_id and s.is_active)
  );

insert into public.zones (id, name, latitude, longitude, radius_meters) values
  ('horizonte', 'Horizonte', 19.432, -99.137, 900),
  ('arboleda', 'Arboleda', 19.413, -99.164, 900),
  ('mirador', 'Mirador', 19.454, -99.120, 1000),
  ('alameda', 'Alameda', 19.443, -99.158, 800),
  ('valle-norte', 'Valle Norte', 19.478, -99.143, 1100);

insert into public.services
  (id, slug, name, icon, color, report_window_minutes, sort_order)
values
  ('electricity', 'electricity', 'Electricidad', 'bolt', '#F59E0B', 120, 1),
  ('internet', 'internet', 'Internet fijo', 'wifi', '#2563EB', 120, 2),
  ('mobile', 'mobile', 'Telefonía móvil', 'signal_cellular_alt', '#7C3AED', 120, 3),
  ('water', 'water', 'Agua potable', 'water_drop', '#0284C7', 1440, 4),
  ('streetlight', 'streetlight', 'Alumbrado público', 'lightbulb', '#D97706', 2880, 5),
  ('gas', 'gas', 'Gas natural', 'local_fire_department', '#EA580C', 240, 6),
  ('flooding', 'flooding', 'Inundaciones', 'flood', '#0F766E', 240, 7),
  ('garbage', 'garbage', 'Recolección de basura', 'delete', '#475569', 2880, 8);

insert into public.zone_updates (zone_id, service_id)
select z.id, s.id from public.zones z cross join public.services s;

create function private.bump_zone_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.zone_updates
  set revision = revision + 1
  where zone_id = new.zone_id and service_id = new.service_id;
  return null;
end;
$$;

create trigger report_inserted
after insert on private.reports
for each row execute function private.bump_zone_revision();

create trigger report_state_changed
after update of created_at, resolved_at on private.reports
for each row
when (old.created_at is distinct from new.created_at or old.resolved_at is distinct from new.resolved_at)
execute function private.bump_zone_revision();

alter publication supabase_realtime add table public.zone_updates;

create function private.report_is_active(
  reported_at timestamptz, resolved_at timestamptz, window_minutes integer, as_of timestamptz
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select resolved_at is null and reported_at > as_of - make_interval(mins => window_minutes);
$$;

create function public.get_zone_status()
returns table (zone_id text, service_id text, reporter_count bigint, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select z.id, s.id, count(distinct r.reporter_id),
    case count(distinct r.reporter_id)
      when 0 then 'none'
      when 1 then 'isolated'
      else 'multiple'
    end
  from public.zones z
  cross join public.services s
  left join private.reports r
    on r.zone_id = z.id and r.service_id = s.id
    and private.report_is_active(r.created_at, r.resolved_at, s.report_window_minutes, statement_timestamp())
  where z.is_active and s.is_active
  group by z.id, s.id;
$$;

create function public.get_dashboard()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with snapshot as materialized (select * from public.get_zone_status()),
  per_service as (
    select s.id as service_id, coalesce(sum(pair.reporter_count), 0)::bigint as reporter_count, s.sort_order
    from public.services s left join snapshot pair on pair.service_id = s.id
    where s.is_active
    group by s.id, s.sort_order
  )
  select jsonb_build_object(
    'total_active_contributions', (select coalesce(sum(reporter_count), 0) from snapshot),
    'monitored_zones_count', (select count(*) from public.zones where is_active),
    'zones_with_multiple_count', (select count(distinct zone_id) from snapshot where status = 'multiple'),
    'per_service_counts', (select coalesce(
      jsonb_agg(to_jsonb(per_service) - 'sort_order' order by sort_order), '[]'::jsonb
    ) from per_service)
  );
$$;

create function private.require_anonymous_reporter()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  reporter uuid := auth.uid();
begin
  if reporter is null or (auth.jwt() -> 'is_anonymous') is distinct from 'true'::jsonb then
    raise insufficient_privilege using message = 'Se requiere una sesión anónima.';
  end if;
  return reporter;
end;
$$;

create function private.require_active_selection(p_zone_id text, p_service_id text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  window_minutes integer;
begin
  if p_zone_id is null or octet_length(p_zone_id) not between 1 and 32
    or p_service_id is null or octet_length(p_service_id) not between 1 and 32 then
    raise invalid_parameter_value using message = 'Zona o servicio no válido.';
  end if;

  perform 1 from public.zones z where z.id = p_zone_id and z.is_active for share;
  if not found then
    raise invalid_parameter_value using message = 'Zona o servicio no válido.';
  end if;

  select s.report_window_minutes into window_minutes
  from public.services s where s.id = p_service_id and s.is_active for share;
  if not found then
    raise invalid_parameter_value using message = 'Zona o servicio no válido.';
  end if;
  return window_minutes;
end;
$$;

create function public.submit_report(p_zone_id text, p_service_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  reporter uuid := private.require_anonymous_reporter();
  window_minutes integer := private.require_active_selection(p_zone_id, p_service_id);
  recent_activations timestamptz[];
  as_of timestamptz;
  affected integer;
begin
  insert into private.submission_limits (reporter_id) values (reporter)
  on conflict (reporter_id) do nothing;

  select activations into recent_activations
  from private.submission_limits where reporter_id = reporter for update;
  as_of := clock_timestamp();

  insert into private.reports (reporter_id, zone_id, service_id, created_at)
  values (reporter, p_zone_id, p_service_id, as_of)
  on conflict (reporter_id, zone_id, service_id) do update
  set created_at = excluded.created_at, resolved_at = null
  where not private.report_is_active(reports.created_at, reports.resolved_at, window_minutes, as_of);
  get diagnostics affected = row_count;
  if affected = 0 then
    return jsonb_build_object('status', 'already_active');
  end if;

  recent_activations := array(
    select activated_at from unnest(recent_activations) as activated_at
    where activated_at > as_of - interval '10 minutes'
  );
  if cardinality(recent_activations) >= 10 then
    raise sqlstate 'PT429' using message = 'Demasiados reportes recientes. Inténtalo más tarde.';
  end if;
  update private.submission_limits
  set activations = array_append(recent_activations, as_of)
  where reporter_id = reporter;

  return jsonb_build_object('status', 'accepted');
end;
$$;

create function public.get_my_active_reports()
returns table (zone_id text, service_id text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  reporter uuid := private.require_anonymous_reporter();
begin
  return query
  select r.zone_id, r.service_id
  from private.reports r
  join public.zones z on z.id = r.zone_id and z.is_active
  join public.services s on s.id = r.service_id and s.is_active
  where r.reporter_id = reporter
    and private.report_is_active(r.created_at, r.resolved_at, s.report_window_minutes, statement_timestamp());
end;
$$;

create function public.resolve_report(p_zone_id text, p_service_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  reporter uuid := private.require_anonymous_reporter();
  window_minutes integer := private.require_active_selection(p_zone_id, p_service_id);
  as_of timestamptz := clock_timestamp();
begin
  update private.reports r
  set resolved_at = as_of
  where r.reporter_id = reporter and r.zone_id = p_zone_id and r.service_id = p_service_id
    and r.created_at <= as_of
    and private.report_is_active(r.created_at, r.resolved_at, window_minutes, as_of);
  return jsonb_build_object('resolved', found);
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.get_zone_status(), public.get_dashboard(),
  public.submit_report(text, text), public.get_my_active_reports(), public.resolve_report(text, text)
  from public, anon, authenticated;
grant execute on function public.get_zone_status(), public.get_dashboard() to anon, authenticated;
grant execute on function public.submit_report(text, text), public.get_my_active_reports(),
  public.resolve_report(text, text) to authenticated;

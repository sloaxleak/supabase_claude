begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(27);

insert into auth.users (id, is_anonymous) values
  ('00000000-0000-4000-8000-000000000001', true),
  ('00000000-0000-4000-8000-000000000002', true);

select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'public has no private schema access');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'sessions have no private schema access');
select ok(not exists (
  select from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and p.proname in ('get_zone_status', 'get_dashboard', 'submit_report', 'get_my_active_reports', 'resolve_report')
), 'exposed RPC entry points do not run as definers');
select is(
  (select jsonb_agg(schemaname || '.' || tablename) from pg_publication_tables where pubname = 'supabase_realtime'),
  '["public.zone_updates"]'::jsonb, 'only the safe signals table is published'
);

set local role anon;
select is((select count(*) from public.zones), 5::bigint, 'five fictional zones');
select is(
  (select jsonb_object_agg(slug, report_window_minutes) from public.services),
  '{"electricity":120,"internet":120,"mobile":120,"water":1440,"streetlight":2880,
    "gas":240,"flooding":240,"garbage":2880}'::jsonb,
  'all service windows match the contract'
);
select is((select count(*) from public.get_zone_status() where reporter_count = 0 and status = 'none'),
  40::bigint, 'every pair starts empty');
select throws_ok($$select * from private.reports$$, '42501', 'permission denied for schema private',
  'public cannot read reports');
select throws_ok($$insert into public.zone_updates (zone_id, service_id) values ('horizonte', 'electricity')$$,
  '42501', 'permission denied for table zone_updates', 'public cannot write signal rows');
select throws_ok($$select public.submit_report('horizonte', 'electricity')$$, '42501',
  'permission denied for function submit_report', 'public cannot submit');
reset role;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","is_anonymous":false}';
set local role authenticated;
select throws_ok($$select private.submit_report('horizonte', 'electricity')$$, '42501',
  'permission denied for schema private', 'sessions cannot invoke privileged helpers by name');
select throws_ok($$select public.submit_report('horizonte', 'electricity')$$, '42501',
  'Se requiere una sesión anónima.', 'a non-anonymous session cannot submit');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","is_anonymous":true}';
select throws_ok($$insert into private.reports default values$$, '42501',
  'permission denied for schema private', 'sessions cannot insert reports directly');
select throws_ok($$select public.submit_report('horizonte', 'unknown')$$, '22023',
  'Zona o servicio no válido.', 'invalid service is rejected');
select throws_ok($$select public.submit_report(repeat('a', 33), 'electricity')$$, '22023',
  'Zona o servicio no válido.', 'oversized zone is rejected');
select is(public.submit_report('horizonte', 'electricity'), '{"status":"accepted"}'::jsonb, 'first submit');
select is(public.submit_report('horizonte', 'electricity'), '{"status":"already_active"}'::jsonb,
  'active duplicate is idempotent');
select is((select revision from public.zone_updates where zone_id = 'horizonte' and service_id = 'electricity'),
  1::bigint, 'duplicate sends no additional revision');
select is((select status from public.get_zone_status() where zone_id = 'horizonte' and service_id = 'electricity'),
  'isolated', 'one identity is isolated');

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","is_anonymous":true}';
select is((select count(*) from public.get_my_active_reports()), 0::bigint, 'cannot read another identity’s state');
select is(public.resolve_report('horizonte', 'electricity'), '{"resolved":false}'::jsonb,
  'resolving without an own report is an idempotent no-op');
select is(public.submit_report('horizonte', 'electricity'), '{"status":"accepted"}'::jsonb, 'second identity submits');
select is(public.submit_report('mirador', 'internet'), '{"status":"accepted"}'::jsonb, 'other pair submits');
select is(public.get_dashboard() - 'per_service_counts',
  '{"total_active_contributions":3,"monitored_zones_count":5,"zones_with_multiple_count":1}'::jsonb,
  'dashboard counts contributions and distinct zones');
select is(public.resolve_report('horizonte', 'electricity'), '{"resolved":true}'::jsonb, 'own report resolves');
select is((select reporter_count from public.get_zone_status()
  where zone_id = 'horizonte' and service_id = 'electricity'), 1::bigint, 'resolution leaves the other report active');
reset role;

update private.reports set created_at = statement_timestamp() - interval '2 hours'
where zone_id = 'horizonte' and resolved_at is null;
set local role anon;
select is((select reporter_count from public.get_zone_status()
  where zone_id = 'horizonte' and service_id = 'electricity'), 0::bigint, 'expiry needs no deletion');
reset role;

select * from finish();
rollback;

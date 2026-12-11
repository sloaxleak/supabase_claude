create policy deny_client_reports on private.reports as restrictive
  for all to anon, authenticated using (false) with check (false);
create policy deny_client_submission_limits on private.submission_limits as restrictive
  for all to anon, authenticated using (false) with check (false);

alter function public.get_zone_status() set schema private;
alter function public.get_dashboard() set schema private;
alter function public.submit_report(text, text) set schema private;
alter function public.get_my_active_reports() set schema private;
alter function public.resolve_report(text, text) set schema private;

-- SQL bodies bind the reviewed functions at definition time; callers need no
-- USAGE on private, and PostgREST exposes only the invoker entry points.
create function public.get_zone_status()
returns table (zone_id text, service_id text, reporter_count bigint, status text)
language sql
stable
set search_path = ''
begin atomic
  select * from private.get_zone_status();
end;

create function public.get_dashboard()
returns jsonb
language sql
stable
set search_path = ''
return private.get_dashboard();

create function public.submit_report(p_zone_id text, p_service_id text)
returns jsonb
language sql
set search_path = ''
return private.submit_report(p_zone_id, p_service_id);

create function public.get_my_active_reports()
returns table (zone_id text, service_id text)
language sql
stable
set search_path = ''
begin atomic
  select * from private.get_my_active_reports();
end;

create function public.resolve_report(p_zone_id text, p_service_id text)
returns jsonb
language sql
set search_path = ''
return private.resolve_report(p_zone_id, p_service_id);

revoke all on function public.get_zone_status(), public.get_dashboard(),
  public.submit_report(text, text), public.get_my_active_reports(), public.resolve_report(text, text)
  from public, anon, authenticated;
grant execute on function public.get_zone_status(), public.get_dashboard() to anon, authenticated;
grant execute on function public.submit_report(text, text), public.get_my_active_reports(),
  public.resolve_report(text, text) to authenticated;

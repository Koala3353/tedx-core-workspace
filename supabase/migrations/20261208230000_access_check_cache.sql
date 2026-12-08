-- Speed: remember each role assignment's access check for the rest of the request.
-- app_private.effective_role_assignments runs access_lineage_current for every assignment row, and
-- reads such as read_overview reach that view many times, so one call ran the same check hundreds of
-- times (about 1 s for 21 members). Results are kept in transaction-local settings, so they vanish when
-- the request ends. Any write to a table the check reads bumps an epoch that invalidates the cache, so a
-- command that changes roles and then checks access in the same call still sees the change.
begin;

create or replace function app_private.access_epoch() returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('app.access_epoch', true), ''), '0') || '@' || statement_timestamp()::text
$$;

create or replace function app_private.bump_access_epoch() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform set_config('app.access_epoch',
    (coalesce(nullif(split_part(current_setting('app.access_epoch', true), '@', 1), ''), '0')::bigint + 1)::text, true);
  return null;
end $$;
revoke all on function app_private.bump_access_epoch() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'public.role_assignments','public.roles','public.role_permissions','public.term_memberships','public.members',
    'public.unit_memberships','public.org_units','public.terms','public.organizations','public.delegation_ceilings',
    'public.access_assignment_sources','public.access_role_versions','public.verified_app_custodians',
    'app_private.tedx_positions','app_private.tedx_seat_grants','app_private.tedx_seats'
  ] loop
    execute format('drop trigger if exists zz_access_epoch on %s', t);
    execute format('create trigger zz_access_epoch after insert or update or delete or truncate on %s for each statement execute function app_private.bump_access_epoch()', t);
  end loop;
  -- work_items change constantly; only archiving affects access.
  drop trigger if exists zz_access_epoch on public.work_items;
  create trigger zz_access_epoch after insert or delete or update of archived_at on public.work_items
    for each statement execute function app_private.bump_access_epoch();
end $$;

-- The original body, unchanged, under a new name. Its recursive call still goes through the
-- cached entry point below, which never caches a nested (non-empty path) call.
alter function app_private.access_lineage_current(uuid, uuid[]) rename to access_lineage_compute;

create function app_private.access_lineage_current(p_assignment uuid, p_path uuid[] default '{}'::uuid[])
returns boolean language plpgsql stable security definer cost 10000 set search_path = '' as $$
declare k text; v text; e text; r boolean;
begin
  if p_assignment is null or cardinality(p_path) > 0 then
    return app_private.access_lineage_compute(p_assignment, p_path);
  end if;
  k := 'app_alc.a' || replace(p_assignment::text, '-', '');
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return split_part(v, '#', 2) = 't';
  end if;
  r := coalesce(app_private.access_lineage_compute(p_assignment, '{}'), false);
  perform set_config(k, e || '#' || case when r then 't' else 'f' end, true);
  return r;
end $$;

-- The view was bound to the renamed function; point it at the cached one.
create or replace view app_private.effective_role_assignments as
  select id, organization_id, term_id, term_membership_id, role_id, scope_type, unit_id, status,
         effective_from, effective_to, granted_by, created_at, created_by, updated_at, updated_by, version, work_id
  from public.role_assignments a
  where app_private.access_lineage_current(id);

revoke all on function app_private.access_lineage_compute(uuid, uuid[]) from public, anon, authenticated;
revoke all on function app_private.access_lineage_current(uuid, uuid[]) from public, anon, authenticated;

-- Speed: a deliverable list checks the same acceptance authority once per deliverable, and each check
-- costs about 20 ms of planning. Remember the answer for the request, under the same epoch as above.
alter function app_private.readiness_authority(uuid, integer, uuid, uuid) rename to readiness_authority_compute;
alter function app_private.readiness_authority_stamp(uuid) rename to readiness_authority_stamp_compute;

create function app_private.readiness_authority(authority uuid, expected integer, term uuid, unit uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare k text; v text; e text; r uuid;
begin
  k := 'app_ra.a' || md5(concat_ws('|', authority, expected, term, unit));
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return nullif(split_part(v, '#', 2), '')::uuid;
  end if;
  r := app_private.readiness_authority_compute(authority, expected, term, unit);
  perform set_config(k, e || '#' || coalesce(r::text, ''), true);
  return r;
end $$;

create function app_private.readiness_authority_stamp(authority uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare k text; v text; e text; r text;
begin
  k := 'app_ras.a' || md5(coalesce(authority::text, ''));
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return nullif(split_part(v, '#', 2), '');
  end if;
  r := app_private.readiness_authority_stamp_compute(authority);
  perform set_config(k, e || '#' || coalesce(r, ''), true);
  return r;
end $$;

revoke all on function app_private.readiness_authority_compute(uuid, integer, uuid, uuid) from public, anon, authenticated;
revoke all on function app_private.readiness_authority_stamp_compute(uuid) from public, anon, authenticated;
revoke all on function app_private.readiness_authority(uuid, integer, uuid, uuid) from public, anon, authenticated;
revoke all on function app_private.readiness_authority_stamp(uuid) from public, anon, authenticated;

commit;

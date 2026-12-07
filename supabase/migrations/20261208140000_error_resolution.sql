-- Error resolution for the developer portal (2026-12-08). The Errors view had no way to say "this is fixed".
--
-- app_private.client_errors (one row per fingerprint) gains resolved_at, resolved_by (the developer's term
-- membership) and resolved_note. A group's status is derived, never stored:
--   open      resolved_at is null
--   fixed     resolved_at is set and the error has not been seen since (last_seen <= resolved_at)
--   reopened  resolved_at is set but log_client_error saw it again afterwards (last_seen > resolved_at)
-- So a fixed error that comes back reopens itself with no extra write in the hot logging path.
--
-- public.set_client_error_resolved(term, fingerprint, resolved, note): developers only. true marks the group
-- fixed now (again, if it had reopened) with an optional note; false clears the resolution (Reopen, Undo).
-- Returns the group in the same shape read_client_error_groups uses.
--
-- public.read_client_error_groups gains p_status ('open' = open + reopened, the default; 'fixed'; 'all') and
-- returns status, resolved, resolvedAt, resolvedNote, resolvedBy per group and counts {open, fixed, all} for the
-- window. The old three-argument function is dropped and replaced by one whose fourth argument has a default,
-- so the current client (named arguments, three of them) keeps working; an overload would make that call
-- ambiguous.
--
-- public.read_developer_overview: errors.groups, errors.active, errors.newThisWeek and errors.hitsThisWeek leave
-- out fixed groups (a reopened group counts again); errors.fixed is the number of groups currently fixed.
begin;

alter table app_private.client_errors
  add column resolved_at timestamptz,
  add column resolved_by uuid references public.term_memberships(id) on delete set null,
  add column resolved_note text constraint client_errors_resolved_note_check check (resolved_note is null or length(resolved_note) between 1 and 500);
alter table app_private.client_errors add constraint client_errors_resolution_shape
  check (resolved_at is not null or (resolved_by is null and resolved_note is null));
create index client_errors_resolved_by on app_private.client_errors(resolved_by) where resolved_by is not null;

update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
where source_key = 'app_private.client_errors';

create function app_private.client_error_status(e app_private.client_errors) returns text
language sql immutable set search_path = '' as $$
  select case when e.resolved_at is null then 'open' when e.last_seen > e.resolved_at then 'reopened' else 'fixed' end
$$;

-- One error group as the portal shows it. p_term_id picks the bug ticket of that term.
create function app_private.client_error_group(e app_private.client_errors, p_term_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('fingerprint', e.fingerprint, 'kind', e.kind, 'message', e.message, 'route', e.route,
    'stack', e.stack, 'build', e.build, 'browser', e.agent, 'hits', e.hits, 'firstSeen', e.first_seen, 'lastSeen', e.last_seen,
    'isNew', e.first_seen > statement_timestamp() - interval '7 days',
    'people', (select count(distinct h.auth_user_id) from app_private.client_error_hits h where h.fingerprint = e.fingerprint),
    'ticket', (select jsonb_build_object('id', r.id, 'status', r.status) from app_private.feature_requests r
      where r.term_id = p_term_id and r.error_fingerprint = e.fingerprint),
    'status', app_private.client_error_status(e),
    'resolved', e.resolved_at is not null,
    'resolvedAt', e.resolved_at,
    'resolvedNote', e.resolved_note,
    'resolvedBy', case when e.resolved_by is not null then app_private.feature_request_person(e.resolved_by) end)
$$;

-- ---------- Errors list ----------

drop function public.read_client_error_groups(uuid, text, text);

-- Developers only. Error groups, most recently seen first (at most 100). p_window: '7d', '30d' or 'all'.
-- p_status: 'open' (open and reopened, the default), 'fixed' or 'all'. total counts the window and status;
-- counts gives open/fixed/all for the window so the filter can show them.
create function public.read_client_error_groups(p_term_id uuid, p_search text default null, p_window text default '7d',
  p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; q text := lower(left(nullif(btrim(coalesce(p_search, '')), ''), 200));
  v_status text := coalesce(p_status, 'open');
  since timestamptz := case coalesce(p_window, '7d') when '7d' then statement_timestamp() - interval '7 days'
    when '30d' then statement_timestamp() - interval '30 days' else '-infinity'::timestamptz end;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if coalesce(p_window, '7d') not in ('7d', '30d', 'all') or v_status not in ('open', 'fixed', 'all') then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  return jsonb_build_object(
    'total', (select count(*) from app_private.client_errors e where e.last_seen >= since
      and (v_status = 'all' or (app_private.client_error_status(e) = 'fixed') = (v_status = 'fixed'))),
    'counts', (select jsonb_build_object('open', count(*) filter (where app_private.client_error_status(e) <> 'fixed'),
        'fixed', count(*) filter (where app_private.client_error_status(e) = 'fixed'), 'all', count(*))
      from app_private.client_errors e where e.last_seen >= since),
    'items', coalesce((select jsonb_agg(app_private.client_error_group(e, p_term_id) order by e.last_seen desc, e.fingerprint)
      from (select * from app_private.client_errors e where e.last_seen >= since
        and (v_status = 'all' or (app_private.client_error_status(e) = 'fixed') = (v_status = 'fixed'))
        and (q is null or strpos(lower(concat_ws(' ', e.message, e.route, e.agent, e.build)), q) > 0)
        order by e.last_seen desc, e.fingerprint limit 100) e), '[]'::jsonb));
end;
$$;

-- ---------- Mark fixed / reopen ----------

-- Developers only. p_resolved true: fixed now, with an optional note (at most 500 characters). false: clears the
-- resolution, so the group is open again (Reopen, and Undo after Mark fixed). Returns the group.
create function public.set_client_error_resolved(p_term_id uuid, p_fingerprint text, p_resolved boolean, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; e app_private.client_errors; v_note text := app_private.feature_request_text(p_note, 500);
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null or not exists(select 1 from public.terms t where t.id = p_term_id and t.state = 'active') then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_resolved is null or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$' or length(v_note) > 500 then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  select * into e from app_private.client_errors where fingerprint = p_fingerprint for update;
  if e.fingerprint is null then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  if p_resolved then
    update app_private.client_errors set resolved_at = greatest(statement_timestamp(), last_seen), resolved_by = actor.id, resolved_note = v_note
    where fingerprint = p_fingerprint returning * into e;
  else
    update app_private.client_errors set resolved_at = null, resolved_by = null, resolved_note = null
    where fingerprint = p_fingerprint returning * into e;
  end if;
  return app_private.client_error_group(e, p_term_id);
end;
$$;

-- ---------- Overview ----------

-- Same as 20261208110000 except the errors block: fixed groups are left out (a reopened group counts again),
-- and errors.fixed counts the groups that are fixed now.
create or replace function public.read_developer_overview(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; week timestamptz := statement_timestamp() - interval '7 days'; result jsonb;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null then return jsonb_build_object('developer', false); end if;
  select jsonb_build_object('developer', true,
    'counts', jsonb_build_object('new', count(*) filter (where r.status = 'new'), 'planned', count(*) filter (where r.status = 'planned'),
      'in_progress', count(*) filter (where r.status = 'in_progress'), 'done', count(*) filter (where r.status = 'done'),
      'declined', count(*) filter (where r.status = 'declined'), 'needs_info', count(*) filter (where r.status = 'needs_info'), 'all', count(*)),
    'kinds', jsonb_build_object('feature', count(*) filter (where r.kind = 'feature'), 'bug', count(*) filter (where r.kind = 'bug'),
      'improvement', count(*) filter (where r.kind = 'improvement'), 'message', count(*) filter (where r.kind = 'message')),
    'newThisWeek', count(*) filter (where r.created_at > week),
    'awaitingReply', count(*) filter (where r.status <> 'new' and app_private.feature_request_awaiting_reply(r)),
    'attention', count(*) filter (where r.status = 'new' or app_private.feature_request_awaiting_reply(r)))
  into result
  from app_private.feature_requests r where r.term_id = p_term_id and r.organization_id = actor.organization_id;
  return result || jsonb_build_object(
    'errors', (select jsonb_build_object(
        'groups', count(*) filter (where app_private.client_error_status(e) <> 'fixed'),
        'active', count(*) filter (where app_private.client_error_status(e) <> 'fixed' and e.last_seen > week),
        'newThisWeek', count(*) filter (where app_private.client_error_status(e) <> 'fixed' and e.first_seen > week),
        'fixed', count(*) filter (where app_private.client_error_status(e) = 'fixed'),
        'hitsThisWeek', coalesce((select sum(h.hits) from app_private.client_error_hits h join app_private.client_errors x on x.fingerprint = h.fingerprint
          where h.hour > week and app_private.client_error_status(x) <> 'fixed'), 0))
      from app_private.client_errors e),
    'recent', coalesce((select jsonb_agg(app_private.feature_request_summary(x, true) order by x.updated_at desc, x.id)
      from (select * from app_private.feature_requests r where r.term_id = p_term_id and r.organization_id = actor.organization_id
        order by r.updated_at desc, r.id limit 5) x), '[]'::jsonb));
end;
$$;

revoke all on function app_private.client_error_status(app_private.client_errors), app_private.client_error_group(app_private.client_errors, uuid),
  public.read_client_error_groups(uuid, text, text, text), public.set_client_error_resolved(uuid, text, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function public.read_client_error_groups(uuid, text, text, text), public.set_client_error_resolved(uuid, text, boolean, text)
  to authenticated;

-- Only the table changed here is checked (the live catalog has unrelated drift, see 20261208110000).
do $$
begin
  if not exists(select 1 from app_private.disposition_sources s where s.source_key = 'app_private.client_errors'
      and s.structure_hash = app_private.disposition_structure(s.source_key)) then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed';
  end if;
end $$;

commit;

-- Developer portal (owner request, 2026-12-08): "Make sure the developer's centralized request portal has
-- all the feature requests, bug reports, etc. It should all be centralized."
--
-- One place for the developer (app_private.developer_members) at /developer:
--   Inbox     every ticket of the term: feature requests, bug reports, improvements, and now messages sent
--             with "Message the developer" (kind 'message'). read_feature_request_inbox already returns
--             every kind; p_kind 'message' filters to messages.
--   Errors    client error groups (app_private.client_errors, one row per fingerprint) with hits, people
--             affected, route, browser, first and last seen, and the bug ticket made from it, if any.
--   Overview  counts by status and kind, new this week, waiting for a developer reply, error totals.
--
-- Messages. Until now "Message the developer" only sent an email. The developer-message edge function now
-- also calls public.record_developer_message as the signed-in sender, which stores the message as a ticket
-- (kind 'message', source 'message') in the sender's current term, so it shows in the inbox and the sender
-- can follow replies under Request a feature. Guests (no core membership) are not stored; their email still
-- goes out. Messages do not need the head/PM/admin rule that feature requests have: anyone may message.
--
-- Bugs from errors. public.create_bug_from_error turns an error group into a bug ticket (source 'error',
-- error_fingerprint set). One ticket per fingerprint and term; asking again returns the same ticket.
--
-- Badge. public.read_developer_overview never fails for non-developers: it returns {developer:false}, so the
-- shell can call it for everyone to decide whether to show the Developer entry and its count.
begin;

alter table app_private.feature_requests drop constraint feature_requests_kind_check;
alter table app_private.feature_requests add constraint feature_requests_kind_check
  check (kind in ('feature', 'bug', 'improvement', 'message'));
alter table app_private.feature_requests
  add column source text not null default 'portal' constraint feature_requests_source_check check (source in ('portal', 'message', 'error')),
  add column error_fingerprint text constraint feature_requests_error_fingerprint_check check (error_fingerprint is null or error_fingerprint ~ '^[a-f0-9]{64}$');
alter table app_private.feature_requests add constraint feature_requests_source_shape
  check ((source = 'message') = (kind = 'message') and (source = 'error') = (error_fingerprint is not null));
create unique index feature_requests_error_ticket on app_private.feature_requests(term_id, error_fingerprint) where error_fingerprint is not null;

update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
where source_key = 'app_private.feature_requests';

-- The summary gains source and errorFingerprint (developers only).
create or replace function app_private.feature_request_summary(r app_private.feature_requests, p_developer boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'termId', r.term_id, 'kind', r.kind, 'title', r.title, 'area', r.area, 'urgency', r.urgency,
    'status', r.status, 'createdAt', r.created_at, 'updatedAt', r.updated_at, 'version', r.version, 'source', r.source,
    'errorFingerprint', case when p_developer then r.error_fingerprint end,
    'requester', app_private.feature_request_person(r.requester_id),
    'committee', (select u.name from public.org_units u where u.id = r.unit_id),
    'commentCount', (select count(*) from app_private.feature_request_comments c where c.request_id = r.id and (p_developer or not c.internal)),
    'imageCount', (select count(*) from app_private.feature_request_images i where i.request_id = r.id and i.comment_id is null),
    'lastReplyFromDeveloper', (select app_private.feature_request_is_developer(c.author_id) from app_private.feature_request_comments c
      where c.request_id = r.id and not c.internal order by c.created_at desc, c.id desc limit 1))
$$;

-- Developer membership of the caller in a term, or null (never raises).
create function app_private.developer_actor(p_term uuid) returns public.term_memberships
language plpgsql stable security definer set search_path = '' as $$
declare m public.term_memberships;
begin
  select * into m from public.term_memberships where id = public.current_term_membership(p_term) and membership_kind = 'core';
  if m.id is null or not coalesce(public.has_capability(p_term, 'workspace.read'), false)
    or not app_private.feature_request_is_developer(m.id) then return null; end if;
  return m;
end;
$$;

-- Requests waiting for the developer: the latest public message is from someone who is not a developer.
create function app_private.feature_request_awaiting_reply(r app_private.feature_requests) returns boolean
language sql stable security definer set search_path = '' as $$
  select r.status not in ('done', 'declined') and coalesce((select not app_private.feature_request_is_developer(c.author_id)
    from app_private.feature_request_comments c where c.request_id = r.id and not c.internal
    order by c.created_at desc, c.id desc limit 1), false)
$$;

-- ---------- Messages from "Message the developer" ----------

-- Called by the developer-message edge function with the sender's own session. Returns
-- {stored:true, id} or {stored:false, reason}. Never raises for an ordinary refusal, so the email still goes.
create function public.record_developer_message(p_key uuid, p_topic text, p_subject text, p_message text,
  p_page text default null, p_device text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; r app_private.feature_requests; v_title text; v_details text; v_page text; v_device text; v_area text;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_key is null then return jsonb_build_object('stored', false, 'reason', 'invalid'); end if;
  select tm.* into actor from public.term_memberships tm
    join public.members m on m.id = tm.member_id join public.terms t on t.id = tm.term_id
  where m.auth_user_id = auth.uid() and tm.membership_kind = 'core' and tm.status = 'active'
    and tm.joined_at <= statement_timestamp() and tm.ends_at > statement_timestamp() and t.state = 'active'
  order by tm.joined_at desc, tm.id limit 1;
  if actor.id is null or public.current_term_membership(actor.term_id) is distinct from actor.id then
    return jsonb_build_object('stored', false, 'reason', 'no_membership'); end if;
  select * into r from app_private.feature_requests where id = p_key;
  if r.id is not null then
    if r.requester_id <> actor.id then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
    return jsonb_build_object('stored', true, 'id', r.id);
  end if;
  v_area := case p_topic when 'bug' then 'Something is broken' when 'question' then 'Question' when 'idea' then 'Idea or request'
    when 'access' then 'Access or account' when 'other' then 'Other' end;
  v_title := app_private.feature_request_text(p_subject, 140);
  v_details := app_private.feature_request_text(p_message, 4000);
  v_page := left(app_private.feature_request_text(p_page, 500), 500);
  v_device := left(app_private.feature_request_text(p_device, 500), 500);
  if v_area is null or v_title is null or length(v_title) not between 3 and 140 or v_details is null or length(v_details) > 4000 then
    return jsonb_build_object('stored', false, 'reason', 'invalid'); end if;
  if (select count(*) from app_private.feature_requests x where x.requester_id = actor.id
      and x.created_at > statement_timestamp() - interval '1 hour') >= 10 then
    return jsonb_build_object('stored', false, 'reason', 'limited'); end if;
  insert into app_private.feature_requests(id, organization_id, term_id, requester_id, unit_id, kind, source, title, details, area,
    urgency, device_info, page_url, client_key)
  values (p_key, actor.organization_id, actor.term_id, actor.id, app_private.feature_request_head_unit(actor.term_id, actor.id),
    'message', 'message', v_title, v_details, v_area, 'normal', v_device, v_page, p_key)
  returning * into r;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by)
  values (r.term_id, r.id, null, 'new', actor.id);
  return jsonb_build_object('stored', true, 'id', r.id);
end;
$$;

-- ---------- Overview and badge ----------

-- {developer:false} for everyone else. For developers: counts by status and kind, new this week, waiting for
-- a reply, attention (new + waiting for a reply), error totals, and the five most recent tickets.
create function public.read_developer_overview(p_term_id uuid) returns jsonb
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
    'errors', (select jsonb_build_object('groups', count(*), 'active', count(*) filter (where e.last_seen > week),
        'newThisWeek', count(*) filter (where e.first_seen > week),
        'hitsThisWeek', coalesce((select sum(h.hits) from app_private.client_error_hits h where h.hour > week), 0))
      from app_private.client_errors e),
    'recent', coalesce((select jsonb_agg(app_private.feature_request_summary(x, true) order by x.updated_at desc, x.id)
      from (select * from app_private.feature_requests r where r.term_id = p_term_id and r.organization_id = actor.organization_id
        order by r.updated_at desc, r.id limit 5) x), '[]'::jsonb));
end;
$$;

-- ---------- Errors ----------

-- Developers only. Error groups, most recently seen first (at most 100). p_window: '7d', '30d' or 'all'.
-- people: distinct signed-in people who hit it in the last 8 days (the hour counters are kept 8 days).
create function public.read_client_error_groups(p_term_id uuid, p_search text default null, p_window text default '7d') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; q text := lower(left(nullif(btrim(coalesce(p_search, '')), ''), 200));
  since timestamptz := case coalesce(p_window, '7d') when '7d' then statement_timestamp() - interval '7 days'
    when '30d' then statement_timestamp() - interval '30 days' else '-infinity'::timestamptz end;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if coalesce(p_window, '7d') not in ('7d', '30d', 'all') then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  return jsonb_build_object(
    'total', (select count(*) from app_private.client_errors e where e.last_seen >= since),
    'items', coalesce((select jsonb_agg(jsonb_build_object('fingerprint', e.fingerprint, 'kind', e.kind, 'message', e.message, 'route', e.route,
        'stack', e.stack, 'build', e.build, 'browser', e.agent, 'hits', e.hits, 'firstSeen', e.first_seen, 'lastSeen', e.last_seen,
        'isNew', e.first_seen > statement_timestamp() - interval '7 days',
        'people', (select count(distinct h.auth_user_id) from app_private.client_error_hits h where h.fingerprint = e.fingerprint),
        'ticket', (select jsonb_build_object('id', r.id, 'status', r.status) from app_private.feature_requests r
          where r.term_id = p_term_id and r.error_fingerprint = e.fingerprint))
        order by e.last_seen desc, e.fingerprint)
      from (select * from app_private.client_errors e where e.last_seen >= since
        and (q is null or strpos(lower(concat_ws(' ', e.message, e.route, e.agent, e.build)), q) > 0)
        order by e.last_seen desc, e.fingerprint limit 100) e), '[]'::jsonb));
end;
$$;

-- Developers only. A bug ticket from an error group (one per fingerprint and term).
create function public.create_bug_from_error(p_term_id uuid, p_fingerprint text, p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; e app_private.client_errors; r app_private.feature_requests; v_title text; v_details text;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null or not exists(select 1 from public.terms t where t.id = p_term_id and t.state = 'active') then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_key is null or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('error-ticket:' || p_term_id || ':' || p_fingerprint, 0));
  select * into r from app_private.feature_requests where term_id = p_term_id and error_fingerprint = p_fingerprint;
  if r.id is not null then return app_private.feature_request_detail(r, true, actor.id); end if;
  select * into e from app_private.client_errors where fingerprint = p_fingerprint;
  if e.fingerprint is null then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  v_title := left('Error: ' || e.message, 140);
  v_details := left(e.message || case when e.stack is not null then E'\n\n' || e.stack else '' end
    || E'\n\nSeen ' || e.hits || case when e.hits = 1 then ' time' else ' times' end || ', first '
    || to_char(e.first_seen at time zone 'Asia/Manila', 'Mon FMDD, YYYY HH24:MI') || ', last '
    || to_char(e.last_seen at time zone 'Asia/Manila', 'Mon FMDD, YYYY HH24:MI') || ' (Manila).', 4000);
  insert into app_private.feature_requests(id, organization_id, term_id, requester_id, unit_id, kind, source, error_fingerprint,
    title, details, area, urgency, device_info, page_url, client_key)
  values (p_key, actor.organization_id, p_term_id, actor.id, null, 'bug', 'error', e.fingerprint, v_title, v_details,
    'Client error (' || e.kind || ')', 'normal',
    nullif(concat_ws(', ', e.agent, case when e.build is not null then 'build ' || e.build end), ''), e.route, p_key)
  returning * into r;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by)
  values (p_term_id, r.id, null, 'new', actor.id);
  return app_private.feature_request_detail(r, true, actor.id);
end;
$$;

revoke all on function app_private.developer_actor(uuid), app_private.feature_request_awaiting_reply(app_private.feature_requests),
  public.record_developer_message(uuid, text, text, text, text, text), public.read_developer_overview(uuid),
  public.read_client_error_groups(uuid, text, text), public.create_bug_from_error(uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.record_developer_message(uuid, text, text, text, text, text), public.read_developer_overview(uuid),
  public.read_client_error_groups(uuid, text, text), public.create_bug_from_error(uuid, text, uuid)
  to authenticated;

-- Only the table changed here is checked: the live catalog already has unrelated drift (work_items,
-- request_types, tedx_assist_usage as of 2026-12-08), which this migration must not hide or depend on.
do $$
begin
  if not exists(select 1 from app_private.disposition_sources s where s.source_key = 'app_private.feature_requests'
      and s.structure_hash = app_private.disposition_structure(s.source_key)) then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed';
  end if;
end $$;

commit;

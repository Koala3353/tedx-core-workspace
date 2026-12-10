-- Feature requests: an "On hold" status, and Open / Old requests filters (owner request, 2026-12-10):
-- "add a way to see old requests on the dashboard, also categories color coded like reject, accept, in queue, on hold".
-- on_hold: the developer has paused a request (waiting on something outside the app, such as access from another
-- account). It counts as open. The inbox and overview also report open (anything not done or declined) and closed
-- (done or declined) counts, and read_feature_request_inbox accepts p_status 'open' or 'closed'.

alter table app_private.feature_requests drop constraint feature_requests_status_check,
  add constraint feature_requests_status_check check (status in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info', 'on_hold'));
alter table app_private.feature_request_events drop constraint feature_request_events_from_status_check,
  add constraint feature_request_events_from_status_check check (from_status is null or from_status in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info', 'on_hold')),
  drop constraint feature_request_events_to_status_check,
  add constraint feature_request_events_to_status_check check (to_status in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info', 'on_hold'));

CREATE OR REPLACE FUNCTION public.set_feature_request_status(p_request_id uuid, p_status text, p_version integer, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v record; r app_private.feature_requests; v_note text;
begin
  select * into v from app_private.feature_request_visible(p_request_id, true);
  if not v.developer then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_status is null or p_status not in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info', 'on_hold') then
    raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  v_note := app_private.feature_request_text(p_note, 1000);
  if length(v_note) > 1000 then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  select * into r from app_private.feature_requests where id = p_request_id for update;
  if r.version <> p_version then raise exception using errcode = '40001', message = 'stale_version'; end if;
  if r.status = p_status and v_note is null then return app_private.feature_request_detail(r, true, (v.actor).id); end if;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by, note)
  values (r.term_id, r.id, r.status, p_status, (v.actor).id, v_note);
  update app_private.feature_requests set status = p_status, version = version + 1, updated_at = statement_timestamp()
    where id = r.id returning * into r;
  return app_private.feature_request_detail(r, true, (v.actor).id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.read_feature_request_inbox(p_term_id uuid, p_status text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_search text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor public.term_memberships; q text := lower(left(nullif(btrim(coalesce(p_search, '')), ''), 200));
begin
  actor := app_private.request_actor(p_term_id, false);
  if not app_private.feature_request_is_developer(actor.id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_build_object(
        'new', count(*) filter (where r.status = 'new'), 'planned', count(*) filter (where r.status = 'planned'),
        'in_progress', count(*) filter (where r.status = 'in_progress'), 'done', count(*) filter (where r.status = 'done'),
        'declined', count(*) filter (where r.status = 'declined'), 'needs_info', count(*) filter (where r.status = 'needs_info'),
        'on_hold', count(*) filter (where r.status = 'on_hold'),
        'open', count(*) filter (where r.status not in ('done', 'declined')), 'closed', count(*) filter (where r.status in ('done', 'declined')),
        'all', count(*))
      from app_private.feature_requests r where r.term_id = p_term_id and r.organization_id = actor.organization_id),
    'items', coalesce((select jsonb_agg(app_private.feature_request_summary(r, true)
        order by case r.urgency when 'high' then 0 when 'normal' then 1 else 2 end, r.updated_at desc, r.id)
      from app_private.feature_requests r
        join public.term_memberships tm on tm.id = r.requester_id join public.members m on m.id = tm.member_id
        left join public.org_units u on u.id = r.unit_id
      where r.term_id = p_term_id and r.organization_id = actor.organization_id
        and (p_status is null or r.status = p_status
          or (p_status = 'open' and r.status not in ('done', 'declined')) or (p_status = 'closed' and r.status in ('done', 'declined'))) and (p_kind is null or r.kind = p_kind)
        and (q is null or strpos(lower(concat_ws(' ', r.title, r.details, r.area, m.display_name, u.name)), q) > 0)
      ), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.read_developer_overview(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor public.term_memberships; week timestamptz := statement_timestamp() - interval '7 days'; result jsonb;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null then return jsonb_build_object('developer', false); end if;
  select jsonb_build_object('developer', true,
    'counts', jsonb_build_object('new', count(*) filter (where r.status = 'new'), 'planned', count(*) filter (where r.status = 'planned'),
      'in_progress', count(*) filter (where r.status = 'in_progress'), 'done', count(*) filter (where r.status = 'done'),
      'declined', count(*) filter (where r.status = 'declined'), 'needs_info', count(*) filter (where r.status = 'needs_info'),
        'on_hold', count(*) filter (where r.status = 'on_hold'),
        'open', count(*) filter (where r.status not in ('done', 'declined')), 'closed', count(*) filter (where r.status in ('done', 'declined')), 'all', count(*)),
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
$function$;

CREATE OR REPLACE FUNCTION app_private.notify_feature_request_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r app_private.feature_requests;
begin
  if new.from_status is null or new.from_status = new.to_status then return null; end if;
  select * into r from app_private.feature_requests where id = new.request_id;
  if r.requester_id = new.changed_by then return null; end if;
  perform app_private.notify(r.requester_id, 'feature.status', r.id,
    case new.to_status when 'planned' then 'Your request is planned' when 'in_progress' then 'The developer is working on your request'
      when 'done' then 'Your request is done' when 'declined' then 'Your request was declined'
      when 'needs_info' then 'The developer needs more from you' when 'on_hold' then 'Your request is on hold' else 'Your request is open again' end,
    left(r.title, 140), '/feature-requests/' || r.id, 'fre:' || new.id, new.to_status = 'needs_info');
  return null;
exception when others then
  raise warning using message = 'feature_request_notify_failed', detail = sqlstate; return null;
end;
$function$;

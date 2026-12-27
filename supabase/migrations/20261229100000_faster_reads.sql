-- Faster page reads. No change to who can see or do anything: every member's results were compared
-- before and after this migration.

-- 1. The planner believed this check was almost free, so it ran on every work item before the cheap
--    filters (term, kind, archived). One call costs about 1 ms, so say so and it runs last.
alter function public.can_access_work(uuid, text) cost 10000;

-- 2. The bell. It built the whole list twice (once through read_notifications, whose items it threw
--    away), and it worked out the next action, a full task read, for every group instead of the 20 shown.
create or replace function app_private.notification_group_rows(p_term uuid)
returns setof jsonb language sql stable security definer set search_path to '' as $function$
 with allowed as materialized (
   select n.job_id, app_private.notification_row(n) r from public.notifications n
   where n.recipient_id = public.current_term_membership(p_term)
 ), ranked as (
   select r,
     max((select d.logical_day from public.notification_rule_reservations item join public.notification_digests d on d.id = item.digest_id where item.job_id = allowed.job_id)) over (partition by r->>'href') digest_day,
     row_number() over (partition by r->>'href' order by (r->>'at')::timestamptz desc, r->>'id' desc) rank,
     count(*) over (partition by r->>'href') updates,
     sum((r->>'version')::integer) over (partition by r->>'href') v,
     encode(sha256(convert_to((jsonb_agg(jsonb_build_array(r->>'id', r->>'version')) over (partition by r->>'href' order by r->>'id' rows between unbounded preceding and unbounded following))::text, 'UTF8')), 'hex') snapshot,
     bool_and((r->>'read')::boolean) over (partition by r->>'href') seen
   from allowed where r is not null
 )
 select r || jsonb_build_object('version', v, 'read', seen, 'count', updates, 'snapshot', snapshot, 'digestDay', digest_day,
   'action', case when (r->>'actionable')::boolean then
     case when r->>'href' like '/tasks/%' then 'Open task and update progress'
       when r->>'href' like '/deliverables/%' then 'Open deliverable and check submission'
       when r->>'href' like '/working-together/handoffs/%' then 'Open handoff and review response'
       when r->>'href' like '/working-together/%' then 'Open agreement and review response'
       else 'Open request and review current decision' end
     else 'Open current update' end)
 from ranked where rank = 1
$function$;
revoke all on function app_private.notification_group_rows(uuid) from public, anon, authenticated;

create or replace function app_private.notification_groups(p_term uuid)
returns setof jsonb language sql stable security definer set search_path to '' as $function$
 select r || app_private.notification_action(r) from app_private.notification_group_rows(p_term) r
$function$;

create or replace function app_private.p46_read_read_notification_groups(p_term_id uuid, p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare m uuid; rows jsonb; total integer; unread integer; pref public.notification_preferences;
begin
 -- The same two checks that read_notifications makes.
 m := public.current_term_membership(p_term_id);
 if m is null or not public.has_capability(p_term_id, 'workspace.read') then
   raise exception using errcode = '42501', message = 'command_permission_denied';
 end if;
 if p_page is null or p_page not between 1 and 10000 then
   raise exception using errcode = '22023', message = 'command_validation_failed';
 end if;
 with allowed as materialized (select r from app_private.notification_group_rows(p_term_id) r),
 page as materialized (
   select r from allowed order by (r->>'at')::timestamptz desc, r->>'id' desc offset (p_page - 1) * 20 limit 20)
 select coalesce((select jsonb_agg(r || app_private.notification_action(r) order by (r->>'at')::timestamptz desc, r->>'id' desc) from page), '[]'),
   (select count(*) from allowed), (select count(*) from allowed where not (r->>'read')::boolean)
 into rows, total, unread;
 select * into pref from public.notification_preferences where membership_id = m;
 return jsonb_build_object('items', rows, 'unread', unread, 'hasMore', p_page * 20 < total,
   'preference', jsonb_build_object('mode', coalesce(pref.mode, 'immediate'), 'version', coalesce(pref.version, 0)),
   'canManage', public.has_capability(p_term_id, 'admin.configure'));
end
$function$;

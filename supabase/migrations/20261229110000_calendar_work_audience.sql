-- The calendar shows a task or deliverable only to the people on it (assignee, collaborators, owner),
-- the heads of its committee, PMs and admins. Before this, any core member could see the dates of
-- every ordinary deliverable. Events and meetings keep their own audience.
create or replace function app_private.calendar_work_visible(w public.work_items)
returns boolean language sql stable security definer set search_path to '' as $function$
  select coalesce(exists (
      select 1 from public.term_memberships me
      where me.id = public.current_term_membership(w.term_id)
        and (me.member_id = w.owner_member_id
          or exists (select 1 from public.tasks t where t.work_item_id = w.id and t.assignee_id = me.member_id)
          or exists (select 1 from public.task_collaborators c where c.work_item_id = w.id and c.member_id = me.member_id)))
    or case w.kind when 'task' then app_private.task_manager(w)
         when 'deliverable' then app_private.manage_deliverable(w.term_id, w.lead_unit_id) else false end, false)
$function$;
revoke all on function app_private.calendar_work_visible(public.work_items) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION app_private.calendar_rows_before_bookings(term uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare w public.work_items;e public.calendar_events;kind text;dt date;start_at timestamptz;state text;title text;ordinary boolean;begin
 for w in select wi.*from public.work_items wi where wi.term_id=term and wi.archived_at is null and wi.kind in('announcement','task','deliverable')loop
 if w.kind='announcement'then
 select *into e from public.calendar_events where work_item_id=w.id;if e.work_item_id is null or not app_private.calendar_visible(w,e)then continue;end if;
 return next jsonb_build_object('key','local:'||w.id,'version',w.version,'title',e.title,'description',e.description,'location',e.location,'visibility',e.visibility,'unitId',w.lead_unit_id,'allDay',e.all_day,'startOn',e.start_on,'endOn',e.end_on,'startsAt',e.starts_at,'endsAt',e.ends_at,'state',e.state,'updatedAt',w.updated_at,'source','local','href',null,'canEdit',app_private.calendar_editor(term,e.visibility,w.lead_unit_id,w.owner_member_id),'exportAllowed',e.visibility='core'and public.has_capability(term,'workspace.read'));
 else
 if not app_private.calendar_work_visible(w)then continue;end if;
 if not public.can_access_work(w.id,case when w.classification='ordinary'and w.kind='deliverable'then 'summary'else 'detail'end)then continue;end if;
 ordinary:=w.classification='ordinary';select case when w.kind='task'then(select workflow_state from public.tasks where work_item_id=w.id)else(select workflow_state from public.deliverables where work_item_id=w.id)end into state;
 title:=case when ordinary then w.title else 'Private '||w.kind end;
 foreach kind in array array['start','deadline']loop
 dt:=case when kind='start'then w.planned_start_on else w.due_on end;start_at:=case when kind='deadline'and w.due_on is null then w.due_at end;if dt is null and start_at is null then continue;end if;
 return next jsonb_build_object('key',kind||':'||w.id,'version',w.version,'title',case kind when 'start'then 'Planned start · 'else 'Deadline · 'end||title,'description','Source-linked '||kind||'. Work remains authoritative.'||case when start_at is not null then ' Timed deadline uses a one-minute calendar marker; the original deadline is unchanged.'else ''end,'location','','visibility',case when ordinary then 'core'else 'restricted'end,'unitId',w.lead_unit_id,'allDay',dt is not null,'startOn',dt,'endOn',dt+1,'startsAt',start_at,'endsAt',start_at+interval'1 minute','state',case when state='cancelled'then 'cancelled'else 'confirmed'end,'updatedAt',w.updated_at,'source',kind,'href',case w.kind when 'task'then '/tasks/'else '/deliverables/'end||w.id,'canEdit',false,'exportAllowed',ordinary and public.has_capability(term,'workspace.read'));
 end loop;end if;end loop;end$function$;

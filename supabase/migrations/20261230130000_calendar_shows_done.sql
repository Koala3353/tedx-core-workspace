-- Finished work looked open on the calendar: the rows never said whether a task or deliverable was done.
-- The portal now gets `done` with each task and deliverable date, and the shared Google Calendar says "Done:" in the title.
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
 title:=w.title;
 foreach kind in array array['start','deadline']loop
 dt:=case when kind='start'then w.planned_start_on else w.due_on end;start_at:=case when kind='deadline'and w.due_on is null then w.due_at end;if dt is null and start_at is null then continue;end if;
 return next jsonb_build_object('key',kind||':'||w.id,'version',w.version,'title',case kind when 'start'then 'Planned start · 'else 'Deadline · 'end||title,'description','Source-linked '||kind||'. Work remains authoritative.'||case when start_at is not null then ' Timed deadline uses a one-minute calendar marker; the original deadline is unchanged.'else ''end,'location','','visibility',case when ordinary then 'core'else 'restricted'end,'unitId',w.lead_unit_id,'allDay',dt is not null,'startOn',dt,'endOn',dt+1,'startsAt',start_at,'endsAt',start_at+interval'1 minute','state',case when state='cancelled'then 'cancelled'else 'confirmed'end,'updatedAt',w.updated_at,'done',coalesce(state,'')in('done','accepted'),'source',kind,'href',case w.kind when 'task'then '/tasks/'else '/deliverables/'end||w.id,'canEdit',false,'exportAllowed',ordinary and public.has_capability(term,'workspace.read'));
 end loop;end if;end loop;end$function$;

CREATE OR REPLACE FUNCTION app_private.calendar_sync_desired(p_term uuid)
 RETURNS TABLE(work_item_id uuid, payload jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with target as (select colors from app_private.calendar_sync_targets where term_id=p_term),
  events as (
    select w.id,w.lead_unit_id,e.title,coalesce(e.description,'') as body,
      case when e.all_day then e.start_on else (e.starts_at at time zone 'Asia/Manila')::date end as start_on,
      case when e.all_day then e.end_on else ((e.ends_at-interval '1 second') at time zone 'Asia/Manila')::date+1 end as end_on,
      '/calendar'::text as path,'[]'::jsonb as guests,false as private,false as done
    from public.work_items w join public.calendar_events e on e.work_item_id=w.id
    where w.term_id=p_term and w.archived_at is null and e.visibility='core' and e.state='confirmed'
  ),
  work as (
    select w.id,w.lead_unit_id,w.title,
      left(btrim(concat_ws(E'\n\n',nullif(btrim(w.safe_summary),''),nullif(btrim(coalesce(t.body,d.body)),''))),4000) as body,
      least(coalesce(w.planned_start_on,due.day),due.day) as start_on,due.day+1 as end_on,
      case when w.kind='deliverable' then '/deliverables/' else '/tasks/' end||w.id as path,
      coalesce((select jsonb_agg(distinct lower(m.email) order by lower(m.email)) from public.members m
        where m.account_state='active' and m.email is not null and (m.id=t.assignee_id
          or (w.kind='deliverable' and m.id=w.owner_member_id)
          or exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=m.id))),'[]') as guests,true as private,
      coalesce(t.workflow_state,d.workflow_state,'') in ('done','accepted') as done
    from public.work_items w
    left join public.tasks t on t.work_item_id=w.id
    left join public.deliverables d on d.work_item_id=w.id
    cross join lateral (select coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) as day) due
    where w.term_id=p_term and w.archived_at is null and w.kind in ('task','deliverable') and w.classification='ordinary'
      and due.day is not null and coalesce(t.workflow_state,d.workflow_state,'') <> 'cancelled'
  )
  select x.id,jsonb_build_object(
      'title',left(case when x.done then 'Done: ' else '' end||'['||coalesce(u.code,'CORE-WIDE')||'] '||x.title,1000),
      'startOn',x.start_on,'endOn',greatest(x.end_on,x.start_on+1),
      'description',x.body,'path',x.path,
      'colorId',(select nullif(colors->>coalesce(x.lead_unit_id::text,'core'),'') from target),
      'guests',x.guests)
    || case when x.private then jsonb_build_object('private',true) else '{}'::jsonb end
  from (select * from events union all select * from work) x
  left join public.org_units u on u.id=x.lead_unit_id and u.archived_at is null
  where x.start_on is not null and x.end_on is not null;
$function$;

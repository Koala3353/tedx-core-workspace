-- Tasks and deliverables on the shared Google calendar are marked private: the people invited to them see
-- the details, and everyone else who added the calendar sees only "busy". Meetings are unchanged.
-- The payload hash changes only for work, so only those entries are updated, without new invitations.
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
      '/calendar'::text as path,'[]'::jsonb as guests,false as private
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
          or exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=m.id))),'[]') as guests,true as private
    from public.work_items w
    left join public.tasks t on t.work_item_id=w.id
    left join public.deliverables d on d.work_item_id=w.id
    cross join lateral (select coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) as day) due
    where w.term_id=p_term and w.archived_at is null and w.kind in ('task','deliverable') and w.classification='ordinary'
      and due.day is not null and coalesce(t.workflow_state,d.workflow_state,'') <> 'cancelled'
  )
  select x.id,jsonb_build_object(
      'title',left('['||coalesce(u.code,'CORE-WIDE')||'] '||x.title,1000),
      'startOn',x.start_on,'endOn',greatest(x.end_on,x.start_on+1),
      'description',x.body,'path',x.path,
      'colorId',(select nullif(colors->>coalesce(x.lead_unit_id::text,'core'),'') from target),
      'guests',x.guests)
    || case when x.private then jsonb_build_object('private',true) else '{}'::jsonb end
  from (select * from events union all select * from work) x
  left join public.org_units u on u.id=x.lead_unit_id and u.archived_at is null
  where x.start_on is not null and x.end_on is not null;
$function$;

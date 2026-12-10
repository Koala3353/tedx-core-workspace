-- Tasks with up to 4 people (feature request 8556fdc4). The existing helpers become co-assignees:
-- * check_task_assignment caps helpers at 3 (4 people with the main person), no repeats, and the
--   main person can't also be a helper. The old cap was 30; the most on any task today is 2.
-- * "Assigned to me" (read_tasks view 'assigned') lists tasks you're helping on; "Shared with me"
--   keeps only tasks shared through a grant, so nothing shows twice.
-- * Today (read_overview_p22) lists open tasks for helpers as well as the main person.
-- Helpers could already update and finish a task (task_participant), so no command changes.

CREATE OR REPLACE FUNCTION app_private.check_task_assignment(p_term uuid, p_assignee uuid, p_unit uuid, p_collaborators jsonb, p_actor uuid, p_lead uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$declare person uuid;begin
  -- Up to 4 people on a task: the main person plus at most 3 more, each listed once.
  if jsonb_typeof(p_collaborators) is distinct from 'array' or jsonb_array_length(p_collaborators)>3
    or (select count(distinct value) from jsonb_array_elements_text(p_collaborators))<>jsonb_array_length(p_collaborators)
    or exists(select 1 from jsonb_array_elements_text(p_collaborators) x where x.value=p_assignee::text) then raise exception using errcode='22023',message='command_validation_failed';end if;
  if not (p_assignee=p_actor and p_unit is not distinct from p_lead) and not (coalesce(public.has_capability(p_term,'committee.manage',p_unit),false) or app_private.full_admin(p_term)) then
    raise exception using errcode='42501',message='command_permission_denied';end if;
  if jsonb_array_length(p_collaborators)>0 and not (coalesce(public.has_capability(p_term,'committee.manage',p_unit),false) or app_private.full_admin(p_term)) then raise exception using errcode='42501',message='command_permission_denied';end if;
  for person in select p_assignee union select value::uuid from jsonb_array_elements_text(p_collaborators) loop
    if person is null or not exists(select 1 from public.members m join public.term_memberships mt on mt.member_id=m.id where m.id=person and m.account_state='active' and mt.term_id=p_term and mt.status='active' and mt.joined_at<=statement_timestamp() and mt.ends_at>statement_timestamp())
      or (p_unit is not null and not (person=p_actor and app_private.full_admin(p_term)) and not exists(select 1 from public.unit_memberships um join public.org_units u on u.id=um.unit_id and u.archived_at is null
        join public.term_memberships mt on mt.id=um.term_membership_id where mt.member_id=person and mt.term_id=p_term and um.unit_id=p_unit and um.status='active' and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp())) then
      raise exception using errcode='22023',message='command_validation_failed';end if;
  end loop;
end$function$;

CREATE OR REPLACE FUNCTION app_private.p46_read_read_tasks(p_term_id uuid, p_view text DEFAULT 'assigned'::text, p_page integer DEFAULT 1, p_filters jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare member uuid;result jsonb;q text;units uuid[];states text[];begin
 if p_view not in ('assigned','created','watching','overdue','unit') or p_view is null or p_page is null or p_page not between 1 and 10000 then raise exception using errcode='22023',message='command_validation_failed';end if;
 q:=app_private.list_filter_query(coalesce(p_filters,'{}'::jsonb));
 units:=app_private.list_filter_units(coalesce(p_filters,'{}'::jsonb));
 states:=app_private.list_filter_values(coalesce(p_filters,'{}'::jsonb),'states',array['todo','in_progress','blocked','ready_for_review','done','cancelled']);
 select member_id into member from public.term_memberships where id=public.current_term_membership(p_term_id);
 with permitted as materialized(select w.id,w.due_on,w.due_at,w.owner_display_name,w.lead_unit_id,t.assigned_unit_id,public.read_task(w.id)-array['body','checklist','evidence','parentId'] as item from public.work_items w join public.tasks t on t.work_item_id=w.id
 where w.term_id=p_term_id and w.archived_at is null and member is not null and public.can_access_work(w.id,'detail') and
 case p_view when 'assigned' then (t.assignee_id=member or exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=member)) when 'created' then w.created_by=auth.uid()
 when 'watching' then t.assignee_id is distinct from member and not exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=member) and exists(select 1 from public.record_grants g where g.work_item_id=w.id and app_private.work_grant_matches(g))
 when 'unit' then app_private.task_manager(w) else t.workflow_state not in ('done','cancelled') and (t.assignee_id=member or w.owner_member_id=member or app_private.task_participant(w.id)) and coalesce(w.due_at<statement_timestamp(),w.due_on<(statement_timestamp() at time zone 'Asia/Manila')::date,false) end),
 marked as materialized(select p.*,
   (q is null or app_private.list_search_match(concat_ws(' ',p.item->>'title',p.item->'reference'->>'value',p.item->>'assigneeName',p.owner_display_name,
     (select string_agg(u.name,' ') from public.org_units u where u.id in (p.lead_unit_id,p.assigned_unit_id))),q)) as match_q,
   (units is null or p.lead_unit_id=any(units) or p.assigned_unit_id=any(units)) as match_unit,
   (states is null or p.item->>'state'=any(states)) as match_state
  from permitted p),
 filtered as(select * from marked where match_q and match_unit and match_state),
 page as(select * from filtered order by coalesce(due_at,(due_on+1)::timestamp at time zone 'Asia/Manila') nulls last,id limit 20 offset(p_page-1)*20)
 select jsonb_build_object('items',coalesce((select jsonb_agg(item order by coalesce(due_at,(due_on+1)::timestamp at time zone 'Asia/Manila') nulls last,id)from page),'[]'),
  'total',(select count(*)from filtered),'page',p_page,'unfilteredTotal',(select count(*)from permitted),
  'facets',jsonb_build_object(
   'units',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'count',x.n) order by u.name,u.id)
     from (select unit_id,count(distinct m.id) n from marked m cross join lateral unnest(array[m.lead_unit_id,m.assigned_unit_id]) unit_id
       where m.match_q and m.match_state and unit_id is not null group by unit_id) x join public.org_units u on u.id=x.unit_id),'[]'::jsonb),
   'states',coalesce((select jsonb_object_agg(s,n) from (select item->>'state' s,count(*) n from marked where match_q and match_unit and item->>'state' is not null group by 1) x),'{}'::jsonb)))
 into result;return result;end$function$;

CREATE OR REPLACE FUNCTION app_private.read_overview_p22(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with actor as(select member_id from public.term_memberships where id=public.current_term_membership(p_term_id)),
 handoff_actions as materialized(
 select h.id,h.next_task_id,r.output as title,s.display_name as owner,r.due_on,null::timestamptz as due_at,
 case when(h.state='proposed'and actor.member_id=h.receiver_member_id)or(h.state in('changes_requested','declined')and app_private.handoff_sender(h))then 'actionable'else 'waiting'end as lane,
 case when h.state='proposed'and actor.member_id=h.receiver_member_id then 'Review package and explicitly accept or request changes'
 when h.state='proposed'then 'Await explicit receiver acceptance'when app_private.handoff_sender(h)then 'Review feedback, revise package and resubmit'else 'Await sender revision or scope resolution'end as action,
 case when h.state='proposed'then m.display_name else s.display_name end as person,h.state,u.name as committee
 from public.handoffs h join public.handoff_revisions r on r.handoff_id=h.id and r.revision=h.current_revision
 join public.members s on s.id=h.sender_member_id join public.members m on m.id=h.receiver_member_id join public.org_units u on u.id=h.receiver_unit_id cross join actor
 where h.term_id=p_term_id and h.state in('proposed','changes_requested','declined')and app_private.handoff_visible(h)
 ), eligible as materialized(
 select id,'handoff'::text as source,title,owner,due_on,due_at,lane,action,person,state,committee from handoff_actions
 union all
 select w.id,'task'::text as source,w.title,w.owner_display_name as owner,w.due_on,w.due_at,
 case when exists(select 1 from public.handoffs pending where pending.next_task_id=w.id and pending.state<>'accepted')or t.workflow_state in('blocked','ready_for_review')then 'waiting' else 'actionable'end as lane,
 case when exists(select 1 from public.handoffs pending where pending.next_task_id=w.id and pending.state<>'accepted')then 'Await an explicitly accepted handoff package'else case t.workflow_state when 'blocked'then 'Follow up the recorded blocker'when 'ready_for_review'then 'Await independent scoped review'else 'Update task progress'end end as action,
 case when exists(select 1 from public.handoffs pending where pending.next_task_id=w.id and pending.state<>'accepted')then 'Package participant not shared here; ask your committee head'when t.workflow_state='ready_for_review'then 'Independent reviewer not yet named' when t.workflow_state='blocked'then 'Contact the task owner about the blocker' else coalesce(t.assignee_name,w.owner_display_name)end as person,
 t.workflow_state as state,u.name as committee
 from public.work_items w join public.tasks t on t.work_item_id=w.id join actor on (actor.member_id=t.assignee_id or exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=actor.member_id))
 left join public.org_units u on u.id=t.assigned_unit_id and u.archived_at is null
 where w.term_id=p_term_id and exists(select 1 from public.terms where id=w.term_id and state='active') and w.archived_at is null and public.can_access_work(w.id,'detail') and t.workflow_state not in('done','cancelled') and not exists(select 1 from handoff_actions ha where ha.next_task_id=w.id)
 union all
 select w.id,'deliverable',w.title,w.owner_display_name,w.due_on,w.due_at,
 case when d.is_blocked or d.workflow_state in('submitted','proposed')then 'waiting' else 'actionable'end,
 case when d.is_blocked then 'Follow up the recorded blocker' when d.workflow_state='submitted'then 'Await independent acceptance review' when d.workflow_state='proposed'then 'Await scoped head adoption' else 'Advance outcome and acceptance criteria'end,
 case when d.workflow_state in('submitted','proposed')then 'Scoped reviewer not yet named' else w.owner_display_name end,
 d.workflow_state,u.name
 from public.work_items w join public.deliverables d on d.work_item_id=w.id join actor on actor.member_id=w.owner_member_id
 left join public.org_units u on u.id=w.lead_unit_id and u.archived_at is null
 where w.term_id=p_term_id and exists(select 1 from public.terms where id=w.term_id and state='active') and w.archived_at is null and public.can_access_work(w.id,'detail') and d.workflow_state not in('accepted','cancelled')
 ), page as(select *,coalesce(due_at<statement_timestamp(),due_on<(statement_timestamp()at time zone'Asia/Manila')::date,false) as overdue
 from eligible order by lane,coalesce(due_at,(due_on+1)::timestamp at time zone'Asia/Manila')nulls last,source,id limit 50),
 rows as(select jsonb_build_object('id',id,'source',source,'title',title,'owner',owner,'dueOn',due_on,'dueAt',due_at,'lane',lane,'action',action,'person',person,'state',state,'committee',committee,'overdue',overdue)as item,lane,due_on,due_at,source,id from page)
 select jsonb_build_object('items',coalesce((select jsonb_agg(item order by lane,coalesce(due_at,(due_on+1)::timestamp at time zone'Asia/Manila')nulls last,source,id)from rows),'[]'),'hasMore',(select count(*)>50 from eligible),'refreshedAt',statement_timestamp())
$function$;

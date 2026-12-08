-- Round 10 task page.
-- 1. read_task_history: who changed what on a task (saved versions in task_revisions), for anyone who can open it.
-- 2. submit_handoff_with_next_task: hand finished work to a head of another committee AND create their task in the
--    same step. Before this, a hand-off to a head with no task on their side was accepted with nothing created there,
--    and a hand-off to a person needed a "todo" task already linked after this one. Now the sender can ask for the
--    receiving task to be made as part of the request: it is created in the receiving committee, assigned to that
--    head, linked "must finish first" after the source task, and then the normal submit_handoff runs with it as the
--    next task. Accepting starts that task (existing accept path). Everything happens in one transaction, so a
--    failed hand-off leaves no stray task. All submit_handoff checks still apply on top.
begin;

create function public.read_task_history(p_work_item_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when w.id is null or not public.can_access_work(w.id,'detail') then null else coalesce((
  select jsonb_agg(x.row order by x.v desc) from (
   select r.work_version as v,jsonb_build_object('version',r.work_version,'state',r.state,'reason',left(r.reason,300),
    'actorName',(select m.display_name from public.members m where m.auth_user_id=r.actor_id and m.organization_id=w.organization_id),
    'assigneeName',r.assignee_name,'dueOn',r.due_on,'dueAt',r.due_at,'recordedAt',r.recorded_at) as row
   from public.task_revisions r where r.work_item_id=w.id order by r.work_version desc limit 30) x),'[]'::jsonb) end
 from (select null::int) one left join public.work_items w on w.id=p_work_item_id and w.kind='task'
$$;

create function public.submit_handoff_with_next_task(p_source_task_id uuid,p_receiver_member_id uuid,p_receiver_unit_id uuid,p_manifest_id uuid,p_terms jsonb,p_expected_source_version integer,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare source public.work_items;next_work public.work_items;actor uuid;payload jsonb;result jsonb;sid uuid;receiver_name text;expires timestamptz;edge uuid;
begin
 select * into source from public.work_items where id=p_source_task_id and kind='task';actor:=app_private.synergy_actor(source.term_id);
 if source.id is null or actor is distinct from source.owner_member_id or not app_private.handoff_member(source.term_id,actor)or not public.can_access_work(source.id,'edit')or source.archived_at is not null
  then raise exception using errcode='42501',message='command_permission_denied';end if;
 perform app_private.dependency_lock(source.term_id);
 payload:=jsonb_build_array(p_source_task_id,p_receiver_member_id,p_receiver_unit_id,p_manifest_id,p_terms,p_expected_source_version);
 result:=app_private.begin_work_command('submit_handoff_with_next_task',p_request_id,payload);if result is not null then return result;end if;
 if not exists(select 1 from public.terms where id=source.term_id and state='active')then raise exception using errcode='42501',message='command_permission_denied';end if;
 -- Only to a head of another delivery committee (the same people submit_handoff accepts without a next task).
 if p_receiver_member_id is null or p_receiver_member_id=actor
  or not app_private.synergy_head(source.term_id,p_receiver_unit_id,p_receiver_member_id)or not app_private.handoff_member(source.term_id,p_receiver_member_id,p_receiver_unit_id)
  then raise exception using errcode='22023',message='command_validation_failed';end if;
 if not exists(select 1 from public.tasks where work_item_id=source.id and workflow_state='done')then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 if p_terms is null or jsonb_typeof(p_terms)<>'object'or coalesce(length(btrim(p_terms->>'output')),0)not between 1 and 240 or coalesce(p_terms->>'dueOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then raise exception using errcode='22023',message='command_validation_failed';end if;

 select display_name into receiver_name from public.members where id=p_receiver_member_id;
 insert into public.status_definitions(organization_id,term_id,resource_kind,stable_key,semantic_category,label)values(source.organization_id,source.term_id,'task','p10_todo','draft','To do')on conflict(term_id,resource_kind,stable_key)do nothing;
 select id into sid from public.status_definitions where term_id=source.term_id and resource_kind='task' and stable_key='p10_todo' and semantic_category='draft';
 -- The receiving committee's task: theirs, ordinary (their committee sees it), due when the hand-off is due.
 insert into public.work_items(organization_id,term_id,kind,title,safe_summary,classification,owner_member_id,owner_display_name,lead_unit_id,status_id,due_on,original_due_on)
 values(source.organization_id,source.term_id,'task',btrim(p_terms->>'output'),left('Handed over from '||source.title,240),'ordinary',p_receiver_member_id,receiver_name,p_receiver_unit_id,sid,(p_terms->>'dueOn')::date,(p_terms->>'dueOn')::date)returning * into next_work;
 insert into public.tasks(work_item_id,organization_id,term_id,body,assignee_id,assignee_name,assigned_unit_id,task_type)
 values(next_work.id,source.organization_id,source.term_id,coalesce(nullif(btrim(p_terms->>'criteria'),''),'Handed over from another committee.'),p_receiver_member_id,receiver_name,p_receiver_unit_id,'ordinary');
 insert into public.task_revisions(work_item_id,work_version,state,assignee_id,assignee_name,assigned_unit_id,collaborators,title,due_on,due_at,body,checklist,evidence,reason,actor_id)
 select next_work.id,next_work.version,t.workflow_state,t.assignee_id,t.assignee_name,t.assigned_unit_id,'[]'::jsonb,next_work.title,next_work.due_on,next_work.due_at,t.body,t.checklist,t.completion_evidence,'Created for a hand-off',auth.uid()
 from public.tasks t where t.work_item_id=next_work.id;
 -- Linked "must finish first" after the source, the shape submit_handoff and accept require.
 insert into public.task_dependencies(organization_id,term_id,predecessor_task_id,successor_task_id,dependency_type,required,created_by)
 values(source.organization_id,source.term_id,source.id,next_work.id,'finish_to_start',true,auth.uid())returning id into edge;
 insert into public.task_dependency_events(dependency_id,operation,reason,actor_id)values(edge,'add','Hand-off',auth.uid());
 -- The sender reads the task they asked for (submit_handoff checks it), until their term ends.
 select least((select max(ends_at) from public.term_memberships where term_id=source.term_id and member_id=actor and status='active'),
  (select(closes_on+1)::timestamp at time zone 'Asia/Manila' from public.terms where id=source.term_id))into expires;
 insert into public.record_grants(organization_id,term_id,work_item_id,member_id,grant_kind,expires_at,grantor_id)
 values(source.organization_id,source.term_id,next_work.id,actor,'read',coalesce(expires,statement_timestamp()+interval '180 days'),public.current_term_membership(source.term_id));

 result:=public.submit_handoff(p_source_task_id,p_receiver_member_id,p_receiver_unit_id,p_manifest_id,p_terms,next_work.id,p_expected_source_version,next_work.version,
  md5(p_request_id::text||':handoff')::uuid,null,null);
 result:=result||jsonb_build_object('createdTaskId',next_work.id);
 insert into public.idempotency_keys(actor_id,command,client_key,organization_id,term_id,payload_hash,result_reference)
 values(auth.uid(),'submit_handoff_with_next_task',p_request_id,source.organization_id,source.term_id,encode(sha256(convert_to(payload::text,'UTF8')),'hex'),result);
 return result;
end$$;

revoke all on function public.read_task_history(uuid),public.submit_handoff_with_next_task(uuid,uuid,uuid,uuid,jsonb,integer,uuid)from public,anon,authenticated,service_role;
grant execute on function public.read_task_history(uuid),public.submit_handoff_with_next_task(uuid,uuid,uuid,uuid,jsonb,integer,uuid)to authenticated;
commit;

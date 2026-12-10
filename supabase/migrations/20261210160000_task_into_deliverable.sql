-- Heads and PMs can put a task that isn't in a deliverable into one, from Edit task. One-way only:
-- never out of a deliverable or into a different one, because the deliverable's finance and publicity
-- sign-offs and review step apply to its tasks, and leaving would skip them. Tasks made by an agreement
-- with another committee stay where they are. Access checks don't use the deliverable, so who can see
-- the task doesn't change. The identity guard on work_items allows this one change only while the task
-- command has set app.task_parent_move to that task's id for the current transaction.
-- Both functions are the live definitions with only these spots changed.
CREATE OR REPLACE FUNCTION app_private.protect_work_invariants()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin
  if tg_table_name='audit_events' or tg_table_name='idempotency_keys' then
    raise exception using errcode='42501',message='work_history_immutable';
  elsif tg_table_name='status_definitions' then
    if (new.organization_id,new.term_id,new.resource_kind,new.stable_key,new.semantic_category)
      is distinct from (old.organization_id,old.term_id,old.resource_kind,old.stable_key,old.semantic_category) then
      raise exception using errcode='42501',message='work_status_semantics_immutable'; end if;
  elsif tg_table_name='work_items' then
    -- One exception: the task command may put a task that has no deliverable into one (never out, never between).
    if (new.organization_id,new.term_id,new.kind,new.classification,new.original_due_at,new.original_due_on)
      is distinct from (old.organization_id,old.term_id,old.kind,old.classification,old.original_due_at,old.original_due_on)
      or (new.parent_work_item_id is distinct from old.parent_work_item_id and not (old.kind='task' and old.parent_work_item_id is null
        and new.parent_work_item_id is not null and coalesce(current_setting('app.task_parent_move',true),'')=old.id::text)) then
      raise exception using errcode='42501',message='work_identity_immutable'; end if;
  elsif tg_table_name in ('deliverables','tasks','requests','announcements') then
    if (new.work_item_id,new.organization_id,new.term_id,new.kind) is distinct from (old.work_item_id,old.organization_id,old.term_id,old.kind) then
      raise exception using errcode='42501',message='work_child_identity_immutable'; end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION app_private.task_command_p10(p_command text, p_term uuid, p_id uuid, p_data jsonb, p_version integer, p_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tm public.term_memberships; w public.work_items; t public.tasks; payload jsonb; result jsonb; manager boolean; state text; actor uuid; status uuid; assigned uuid; unit uuid; collaborators jsonb; direct_close boolean; reviewer boolean;begin
  if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>300000
    or exists(select 1 from jsonb_each(p_data)e where e.key not in ('collaborators','checklist') and jsonb_typeof(e.value) not in ('string','null')) then raise exception using errcode='22023',message='command_validation_failed';end if;
  if p_command='create_task' then
    select * into tm from public.term_memberships where id=public.current_term_membership(p_term);
    if not found or not public.has_capability(p_term,'workspace.read') then raise exception using errcode='42501',message='command_permission_denied';end if;
  else
    select * into w from public.work_items where id=p_id and kind='task';
    select * into tm from public.term_memberships where id=public.current_term_membership(w.term_id);
    if w.id is null or tm.id is null or not public.can_access_work(w.id,'edit') then raise exception using errcode='42501',message='command_permission_denied';end if;
    p_term:=w.term_id;
  end if;
  if not exists(select 1 from public.terms term where term.id=p_term and term.state='active') then raise exception using errcode='42501',message='command_permission_denied';end if;
  actor:=tm.member_id;payload:=jsonb_build_array(p_term,p_id,p_data,p_version);result:=app_private.begin_work_command(p_command,p_key,payload);
  if result is not null then if not public.can_access_work((result->>'workItemId')::uuid,'detail') then raise exception using errcode='42501',message='command_permission_denied';end if;return result;end if;
  if p_command<>'create_task' then
    select * into w from public.work_items where id=p_id for update;
    if not public.can_access_work(w.id,'edit') or w.archived_at is not null then raise exception using errcode='42501',message='command_permission_denied';end if;
    if w.version is distinct from p_version then raise exception using errcode='40001',message='command_stale_version';end if;
    select * into t from public.tasks where work_item_id=w.id;manager:=(w.owner_member_id=actor and w.created_by=auth.uid()) or app_private.task_manager(w);reviewer:=app_private.task_reviewer(w);
    if t.workflow_state in ('done','cancelled') then raise exception using errcode='55000',message='command_dependency_blocked';end if;
  end if;
  if p_command in ('create_task','update_task') then
    if p_command='update_task' and t.workflow_state='ready_for_review' then raise exception using errcode='55000',message='command_dependency_blocked';end if;
    perform app_private.check_task_fields(p_data);
    if p_command='create_task' then
      unit:=nullif(p_data->>'leadUnitId','')::uuid;assigned:=coalesce(nullif(p_data->>'assigneeId','')::uuid,actor);
      if unit is not null and not exists(select 1 from public.unit_memberships um join public.org_units u on u.id=um.unit_id and u.archived_at is null
        where um.term_membership_id=tm.id and um.unit_id=unit and um.status='active' and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp()) and not app_private.full_admin(p_term) then raise exception using errcode='42501',message='command_permission_denied';end if;
      perform app_private.check_task_assignment(p_term,assigned,coalesce(nullif(p_data->>'assignedUnitId','')::uuid,unit),coalesce(p_data->'collaborators','[]'),actor,unit);
      if nullif(p_data->>'parentId','') is not null and not exists(select 1 from public.work_items parent where parent.id=(p_data->>'parentId')::uuid and parent.term_id=p_term and parent.kind='deliverable' and parent.archived_at is null and public.can_access_work(parent.id,'edit')) then raise exception using errcode='42501',message='command_permission_denied';end if;
      insert into public.status_definitions(organization_id,term_id,resource_kind,stable_key,semantic_category,label) values(tm.organization_id,p_term,'task','p10_todo','draft','To do') on conflict(term_id,resource_kind,stable_key) do nothing;
      select id into status from public.status_definitions where term_id=p_term and resource_kind='task' and stable_key='p10_todo' and semantic_category='draft';
      insert into public.work_items(organization_id,term_id,kind,title,safe_summary,classification,owner_member_id,owner_display_name,lead_unit_id,parent_work_item_id,status_id,due_on,due_at,original_due_on,original_due_at)
      values(tm.organization_id,p_term,'task',btrim(p_data->>'title'),p_data->>'summary',p_data->>'classification',assigned,(select display_name from public.members where id=assigned),unit,nullif(p_data->>'parentId','')::uuid,status,
        nullif(p_data->>'dueOn','')::date,nullif(p_data->>'dueAt','')::timestamptz,nullif(p_data->>'dueOn','')::date,nullif(p_data->>'dueAt','')::timestamptz) returning * into w;
      insert into public.tasks(work_item_id,organization_id,term_id,body,assignee_id,assignee_name,assigned_unit_id,checklist,task_type) values(w.id,w.organization_id,w.term_id,p_data->>'body',assigned,(select display_name from public.members where id=assigned),coalesce(nullif(p_data->>'assignedUnitId','')::uuid,unit),p_data->'checklist',p_data->>'taskType');
      insert into public.task_collaborators select w.organization_id,w.term_id,w.id,value::uuid from jsonb_array_elements_text(coalesce(p_data->'collaborators','[]')) on conflict do nothing;
      insert into public.record_grants(organization_id,term_id,work_item_id,member_id,grant_kind,expires_at,grantor_id) values(w.organization_id,w.term_id,w.id,actor,'read',tm.ends_at,tm.id);
    else
      if (p_data ? 'parentId' and nullif(p_data->>'parentId','')::uuid is distinct from w.parent_work_item_id) and (not manager or w.parent_work_item_id is not null
        or nullif(p_data->>'parentId','') is null or exists(select 1 from public.contributions c where c.work_item_id=w.id)
        or not exists(select 1 from public.work_items parent where parent.id=(p_data->>'parentId')::uuid and parent.term_id=p_term and parent.kind='deliverable' and parent.archived_at is null and public.can_access_work(parent.id,'edit')))
        then raise exception using errcode='42501',message='command_permission_denied';end if;
      if (p_data->>'leadUnitId') is distinct from w.lead_unit_id::text
        or p_data->>'classification'<>w.classification or p_data->>'taskType'<>t.task_type or (p_data->>'assigneeId')::uuid is distinct from t.assignee_id
        or nullif(p_data->>'assignedUnitId','')::uuid is distinct from t.assigned_unit_id or coalesce((select jsonb_agg(value order by value)from jsonb_array_elements_text(coalesce(p_data->'collaborators','[]'))),'[]')<>coalesce((select jsonb_agg(member_id::text order by member_id) from public.task_collaborators where work_item_id=w.id),'[]'::jsonb) then raise exception using errcode='42501',message='command_permission_denied';end if;
      if not manager and (p_data->>'title'<>w.title or p_data->>'summary'<>w.safe_summary or nullif(p_data->>'dueOn','')::date is distinct from w.due_on or nullif(p_data->>'dueAt','')::timestamptz is distinct from w.due_at
        or (select coalesce(jsonb_agg(e-'done' order by e->>'id'),'[]') from jsonb_array_elements(p_data->'checklist')e)<>(select coalesce(jsonb_agg(e-'done' order by e->>'id'),'[]') from jsonb_array_elements(t.checklist)e)) then raise exception using errcode='42501',message='command_permission_denied';end if;
      if coalesce(length(btrim(p_data->>'reason')),0)=0 then raise exception using errcode='22023',message='command_validation_failed';end if;
      if w.parent_work_item_id is null and nullif(p_data->>'parentId','') is not null then perform set_config('app.task_parent_move',w.id::text,true);end if;
      update public.work_items set title=btrim(p_data->>'title'),safe_summary=p_data->>'summary',parent_work_item_id=coalesce(w.parent_work_item_id,nullif(p_data->>'parentId','')::uuid),due_on=nullif(p_data->>'dueOn','')::date,due_at=nullif(p_data->>'dueAt','')::timestamptz where id=w.id returning * into w;
      perform set_config('app.task_parent_move','',true);
      update public.tasks set body=p_data->>'body',checklist=p_data->'checklist',workflow_state=case when workflow_state='ready_for_review' then 'in_progress' else workflow_state end,completion_evidence=null where work_item_id=w.id;
    end if;
  elsif p_command='assign_task' then
    if exists(select 1 from jsonb_object_keys(p_data) k where k not in ('assigneeId','assignedUnitId','collaborators','reason')) or coalesce(length(btrim(p_data->>'reason')),0) not between 1 and 2000 then raise exception using errcode='22023',message='command_validation_failed';end if;
    assigned:=(p_data->>'assigneeId')::uuid;unit:=nullif(p_data->>'assignedUnitId','')::uuid;collaborators:=coalesce(p_data->'collaborators','[]');
    -- A self-assignee cannot move a task across units; the receiving scoped manager must explicitly accept.
    if not manager and not public.has_capability(w.term_id,'committee.manage',unit) then raise exception using errcode='42501',message='command_permission_denied';end if;
    perform app_private.check_task_assignment(w.term_id,assigned,unit,collaborators,actor,w.lead_unit_id);
    update public.tasks set assignee_id=assigned,assignee_name=(select display_name from public.members where id=assigned),assigned_unit_id=unit,completion_evidence=null,blocked_reason=null,workflow_state='todo',checklist=coalesce((select jsonb_agg(jsonb_set(e,'{done}','false'::jsonb))from jsonb_array_elements(checklist)e),'[]') where work_item_id=w.id;
    delete from public.task_collaborators where work_item_id=w.id;
    insert into public.task_collaborators select w.organization_id,w.term_id,w.id,value::uuid from jsonb_array_elements_text(collaborators) on conflict do nothing;
    update public.work_items set owner_member_id=assigned,owner_display_name=(select display_name from public.members where id=assigned),status_id=(select id from public.status_definitions where term_id=w.term_id and resource_kind='task' and stable_key='p10_todo' and semantic_category='draft') where id=w.id returning * into w;
  elsif p_command='transition_task' then
    if exists(select 1 from jsonb_object_keys(p_data) k where k not in ('state','reason','evidence')) or coalesce(length(btrim(p_data->>'reason')),0) not between 1 and 2000 or coalesce(length(p_data->>'evidence'),0)>4000 then raise exception using errcode='22023',message='command_validation_failed';end if;
    state:=p_data->>'state';
    -- The person who checks review work (another head, else a project manager) may only accept it or send it back.
    if not manager and not app_private.task_participant(w.id) and not (reviewer and t.workflow_state='ready_for_review' and state in ('done','in_progress')) then raise exception using errcode='42501',message='command_permission_denied';end if;
    if state is null or state not in ('todo','in_progress','blocked','ready_for_review','done','cancelled') then raise exception using errcode='22023',message='command_validation_failed';end if;
    if state='cancelled' and not manager then raise exception using errcode='42501',message='command_permission_denied';end if;
    if state='done' then
      if actor is distinct from t.assignee_id and not manager and not reviewer then raise exception using errcode='42501',message='command_permission_denied';end if;
      -- Simple tasks (not linked to a deliverable or agreement, no Budget or Publicity sign-off): the
      -- assignee closes them directly, with or without a note. Everything else keeps its review path.
      direct_close:=app_private.task_direct_close(w.id);
      if (nullif(btrim(p_data->>'evidence'),'') is null and not direct_close) or exists(select 1 from jsonb_array_elements(t.checklist)e where e->>'done'<>'true') or t.workflow_state='blocked' or t.task_type='governed'
        or (t.task_type='review_required' and not direct_close and (t.workflow_state<>'ready_for_review' or not reviewer)) then raise exception using errcode='55000',message='command_dependency_blocked';end if;
    elsif not manager and not reviewer and not app_private.task_participant(w.id) then raise exception using errcode='42501',message='command_permission_denied';end if;
    insert into public.status_definitions(organization_id,term_id,resource_kind,stable_key,semantic_category,label)
    values(w.organization_id,w.term_id,'task','p10_'||state,case state when 'todo' then 'draft' when 'done' then 'completed' when 'cancelled' then 'cancelled' else 'active' end,replace(state,'_',' ')) on conflict(term_id,resource_kind,stable_key) do nothing;
    select id into status from public.status_definitions where term_id=w.term_id and resource_kind='task' and stable_key='p10_'||state;
    update public.tasks set workflow_state=state,blocked_reason=case when state='blocked' then p_data->>'reason' end,completion_evidence=case when state in ('ready_for_review','done') then p_data->>'evidence' else null end where work_item_id=w.id;
    update public.work_items set status_id=status where id=w.id returning * into w;
  else raise exception using errcode='22023',message='command_validation_failed';end if;
  result:=jsonb_build_object('workItemId',w.id,'version',w.version);
  insert into public.task_revisions(work_item_id,work_version,state,assignee_id,assignee_name,assigned_unit_id,collaborators,title,due_on,due_at,body,checklist,evidence,reason,actor_id)
    select w.id,w.version,workflow_state,assignee_id,assignee_name,assigned_unit_id,coalesce((select jsonb_agg(member_id::text order by member_id)from public.task_collaborators where work_item_id=w.id),'[]'),w.title,w.due_on,w.due_at,body,checklist,completion_evidence,coalesce(p_data->>'reason','Created'),auth.uid() from public.tasks where work_item_id=w.id;
  return app_private.finish_work_command(w,p_command,p_key,payload,result,'["task","reasoned_revision"]');
end$function$;

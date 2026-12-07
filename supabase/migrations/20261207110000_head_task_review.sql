-- Head-owned tasks and who checks review work (owner report, 2026-12-07: "what happens if a core
-- head has a task?").
--
-- Before this, a committee head assigned review work in their own committee hit a dead end:
-- transition_task only let a task manager who is not the assignee accept a 'review_required' task.
-- With a second head that works; with one head (for example the owner, sole head of Web
-- Development) nobody could accept it, because project managers are not task managers of a
-- committee they don't sit in. read_overview also never listed submitted tasks for the people who
-- check them, so "Waiting for your OK" on Today stayed empty for heads.
--
-- The rule, in one place (app_private.task_review_route / task_reviewer):
--   * Nobody accepts their own work. The assignee is never a reviewer.
--   * Review work goes to the other heads of the task's committee (lead or assigned unit, active
--     head placements, active memberships). Any task manager who is not the assignee still counts.
--   * If the committee has no head besides the assignee, it goes to the project managers (full
--     admins: admin.configure and roles.manage) who are not the assignee. While such a task waits
--     for review, a PM can open it (can_access_work) and only accept it or send it back.
--   * Ordinary tasks are unchanged: simple ones (no deliverable, agreement or sign-off) the assignee
--     closes directly (20261130110000_task_self_close.sql). A head who is a collaborator on a shared
--     task (the committee setup checklist shares tasks between co-heads) can now close it directly
--     too, instead of being asked for a note.
--
-- Read model:
--   read_task gains `reviewers` ([{id, name}], never the assignee) and `reviewRoute` ('head' | 'pm'),
--   so the task page names who checks the work (and who to tell when stuck), and progressActions
--   lists 'done' and 'in_progress' (accept, send back) for the reviewer.
--   read_overview gains rows for submitted review work the caller checks (lane 'actionable', state
--   'ready_for_review', owner = the assignee), which is what Today's "Waiting for your OK" reads,
--   and names the reviewers on the assignee's own "waiting" row instead of "Independent reviewer
--   not yet named".
--
-- PM names come from TEDx role seats with tier 'leadership' (as read_people_options does).
-- task_command_p10 is the definition from 20261130110000_task_self_close.sql with only the
-- reviewer allowance added; can_access_work is the definition from
-- 20261025002900_request_submission.sql with only task_pm_review added to the task branch.
begin;

-- Other heads of the task's committee (never the assignee).
create function app_private.task_review_heads(p_work_item_id uuid) returns table(member_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select distinct m.id, m.display_name
  from public.work_items w
  join public.tasks t on t.work_item_id = w.id
  join public.unit_memberships um on um.term_id = w.term_id and um.unit_id in (w.lead_unit_id, t.assigned_unit_id)
  join public.org_units u on u.id = um.unit_id and u.archived_at is null
  join public.term_memberships tm on tm.id = um.term_membership_id and tm.status = 'active' and tm.ends_at > statement_timestamp()
  join public.members m on m.id = tm.member_id
  where w.id = p_work_item_id and um.deployment_type = 'head' and um.status = 'active'
    and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp()
    and m.id is distinct from t.assignee_id
$$;

-- Project managers of the task's term (never the assignee).
create function app_private.task_review_pms(p_work_item_id uuid) returns table(member_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select distinct m.id, m.display_name
  from public.work_items w
  join public.tasks t on t.work_item_id = w.id
  join app_private.tedx_seats s on s.term_id = w.term_id and not s.revoked
    and s.starts_at <= statement_timestamp() and s.ends_at > statement_timestamp()
  join app_private.tedx_positions p on p.role_id = s.role_id and p.tier = 'leadership'
  join public.term_memberships tm on tm.id = s.membership_id and tm.status = 'active' and tm.ends_at > statement_timestamp()
  join public.members m on m.id = tm.member_id
  where w.id = p_work_item_id and m.id is distinct from t.assignee_id
$$;

-- 'head' when another head can check the task, else 'pm'.
create function app_private.task_review_route(p_work_item_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from app_private.task_review_heads(p_work_item_id)) then 'head' else 'pm' end
$$;

-- The caller checks this review_required task: not the assignee, and a task manager, or a project
-- manager when no other head can.
create function app_private.task_reviewer(w public.work_items) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare t public.tasks; actor uuid;
begin
  if w.id is null or w.kind <> 'task' then return false; end if;
  select * into t from public.tasks where work_item_id = w.id;
  if t.work_item_id is null or t.task_type <> 'review_required' then return false; end if;
  select member_id into actor from public.term_memberships where id = public.current_term_membership(w.term_id);
  if actor is null or actor = t.assignee_id then return false; end if;
  return app_private.task_manager(w)
    or (app_private.full_admin(w.term_id) and app_private.task_review_route(w.id) = 'pm');
end
$$;

-- A project manager may open a task only while it waits for them to check it.
create function app_private.task_pm_review(w public.work_items) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.work_item_id = w.id and t.task_type = 'review_required' and t.workflow_state = 'ready_for_review')
    and app_private.full_admin(w.term_id)
    and app_private.task_reviewer(w)
$$;

revoke all on function app_private.task_review_heads(uuid), app_private.task_review_pms(uuid), app_private.task_review_route(uuid),
  app_private.task_reviewer(public.work_items), app_private.task_pm_review(public.work_items) from public, anon, authenticated, service_role;

-- Who checks it, for the read model: the other heads, else the PMs (up to 5, by name).
create function app_private.task_reviewer_list(p_work_item_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.member_id, 'name', x.display_name) order by x.display_name, x.member_id), '[]'::jsonb)
  from (
    select * from app_private.task_review_heads(p_work_item_id)
    union all
    select * from app_private.task_review_pms(p_work_item_id) where app_private.task_review_route(p_work_item_id) = 'pm'
    order by 2, 1 limit 5
  ) x
$$;
revoke all on function app_private.task_reviewer_list(uuid) from public, anon, authenticated, service_role;

-- Direct close: the assignee, or a head of the committee who shares the task as a collaborator.
create or replace function app_private.task_direct_close(p_work_item_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare w public.work_items; t public.tasks; actor uuid;
begin
  select * into w from public.work_items where id = p_work_item_id and kind = 'task';
  if w.id is null or w.archived_at is not null or w.parent_work_item_id is not null then return false; end if;
  select * into t from public.tasks where work_item_id = w.id;
  if t.work_item_id is null or t.task_type <> 'ordinary' or t.workflow_state in ('done', 'cancelled')
    or exists (select 1 from public.contributions c where c.work_item_id = w.id) then
    return false;
  end if;
  select member_id into actor from public.term_memberships where id = public.current_term_membership(w.term_id);
  return actor is not null
    and (actor = t.assignee_id
      or (exists (select 1 from public.task_collaborators c where c.work_item_id = w.id and c.member_id = actor) and app_private.task_manager(w)))
    and exists (select 1 from public.terms term where term.id = w.term_id and term.state = 'active')
    and public.can_access_work(w.id, 'edit') and app_private.task_participant(w.id);
end;
$$;
revoke all on function app_private.task_direct_close(uuid) from public, anon, authenticated, service_role;

create or replace function public.can_access_work(p_work_item_id uuid,p_level text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare w public.work_items;member uuid;begin
 if p_level is null or p_level not in('summary','detail','edit','owner') then return false;end if;
 select * into w from public.work_items where id=p_work_item_id;if not found then return false;end if;
 select member_id into member from public.term_memberships where id=public.current_term_membership(w.term_id);
 if w.kind='request' and exists(select 1 from public.requests where work_item_id=w.id and request_type_id is not null) then
  return member=w.owner_member_id and exists(select 1 from public.term_memberships where id=public.current_term_membership(w.term_id) and membership_kind='core')
   and(p_level<>'edit' or exists(select 1 from public.requests where work_item_id=w.id and request_state in('draft','revision_draft')));
 end if;
 if member=w.owner_member_id then return true;end if;if p_level='owner' then return false;end if;
 if w.kind='task' and(app_private.task_participant(w.id)or app_private.task_manager(w)or app_private.task_pm_review(w))then return true;end if;
 if w.kind='deliverable' and app_private.manage_deliverable(w.term_id,w.lead_unit_id)then return true;end if;
 if p_level='summary' and w.classification='ordinary' and public.has_capability(w.term_id,'workspace.read')then return true;end if;
 if public.has_work_capability(w.id,'committee.manage')then return true;end if;
 if p_level<>'edit' and public.has_work_capability(w.id,'workspace.read')then return true;end if;
 return exists(select 1 from public.record_grants g where g.work_item_id=w.id and app_private.work_grant_matches(g)and(p_level<>'edit' or(member is not null and g.grant_kind='edit')));
end$$;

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
      if (p_data->>'leadUnitId') is distinct from w.lead_unit_id::text or (p_data ? 'parentId' and nullif(p_data->>'parentId','')::uuid is distinct from w.parent_work_item_id)
        or p_data->>'classification'<>w.classification or p_data->>'taskType'<>t.task_type or (p_data->>'assigneeId')::uuid is distinct from t.assignee_id
        or nullif(p_data->>'assignedUnitId','')::uuid is distinct from t.assigned_unit_id or coalesce((select jsonb_agg(value order by value)from jsonb_array_elements_text(coalesce(p_data->'collaborators','[]'))),'[]')<>coalesce((select jsonb_agg(member_id::text order by member_id) from public.task_collaborators where work_item_id=w.id),'[]'::jsonb) then raise exception using errcode='42501',message='command_permission_denied';end if;
      if not manager and (p_data->>'title'<>w.title or p_data->>'summary'<>w.safe_summary or nullif(p_data->>'dueOn','')::date is distinct from w.due_on or nullif(p_data->>'dueAt','')::timestamptz is distinct from w.due_at
        or (select coalesce(jsonb_agg(e-'done' order by e->>'id'),'[]') from jsonb_array_elements(p_data->'checklist')e)<>(select coalesce(jsonb_agg(e-'done' order by e->>'id'),'[]') from jsonb_array_elements(t.checklist)e)) then raise exception using errcode='42501',message='command_permission_denied';end if;
      if coalesce(length(btrim(p_data->>'reason')),0)=0 then raise exception using errcode='22023',message='command_validation_failed';end if;
      update public.work_items set title=btrim(p_data->>'title'),safe_summary=p_data->>'summary',due_on=nullif(p_data->>'dueOn','')::date,due_at=nullif(p_data->>'dueAt','')::timestamptz where id=w.id returning * into w;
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
revoke all on function app_private.task_command_p10(text,uuid,uuid,jsonb,integer,uuid) from public, anon, authenticated, service_role;

-- read_task: same as 20261130110000_task_self_close.sql plus reviewers, reviewRoute and the
-- reviewer's actions (accept, send back).
create or replace function app_private.p46_read_read_task(p_work_item_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; creator text; direct_close boolean; actions jsonb; t public.tasks; w public.work_items; route text;
begin
  v := app_private.read_task_p36(p_work_item_id);
  if v is null then return null; end if;
  select m.display_name into creator from public.work_items wi
    join public.members m on m.auth_user_id = wi.created_by and m.organization_id = wi.organization_id
    where wi.id = p_work_item_id
    limit 1;
  select * into w from public.work_items where id = p_work_item_id;
  select * into t from public.tasks where work_item_id = p_work_item_id;
  direct_close := app_private.task_direct_close(p_work_item_id);
  actions := coalesce(v->'progressActions', '[]'::jsonb);
  if direct_close then
    actions := coalesce((select jsonb_agg(a.value order by a.n) from jsonb_array_elements(actions) with ordinality a(value, n)
      where a.value <> '"ready_for_review"'::jsonb), '[]'::jsonb);
    if not (actions ? 'done') and t.workflow_state <> 'blocked' and not app_private.dependency_blocked(p_work_item_id)
        and not exists (select 1 from jsonb_array_elements(t.checklist) c where c->>'done' <> 'true') then
      actions := actions || '"done"'::jsonb;
    end if;
  end if;
  if t.workflow_state = 'ready_for_review' and w.archived_at is null and app_private.task_reviewer(w) then
    if not (actions ? 'done') and not app_private.dependency_blocked(p_work_item_id)
        and not exists (select 1 from jsonb_array_elements(t.checklist) c where c->>'done' <> 'true') then
      actions := actions || '"done"'::jsonb;
    end if;
    if not (actions ? 'in_progress') then actions := actions || '"in_progress"'::jsonb; end if;
  end if;
  route := case when t.task_type = 'governed' then null else app_private.task_review_route(p_work_item_id) end;
  return v || jsonb_build_object('reference', app_private.work_reference(p_work_item_id), 'createdByName', creator,
    'progressActions', actions, 'canCompleteDirectly', direct_close,
    'needsReassignment', app_private.work_needs_reassignment(p_work_item_id),
    'reviewers', case when route is null then '[]'::jsonb else app_private.task_reviewer_list(p_work_item_id) end,
    'reviewRoute', route);
end
$$;
revoke all on function app_private.p46_read_read_task(uuid) from public, anon, authenticated, service_role;

-- read_overview: add the review work the caller checks, and name the reviewers on the assignee's
-- own waiting row.
alter function public.read_overview(uuid) rename to read_overview_p51;
alter function public.read_overview_p51(uuid) set schema app_private;
create function public.read_overview(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; items jsonb; extra jsonb; member uuid; today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  v := app_private.read_overview_p51(p_term_id);
  if v is null then return null; end if;
  select member_id into member from public.term_memberships where id = public.current_term_membership(p_term_id);
  -- The assignee's own submitted task: who checks it, by name.
  items := coalesce((select jsonb_agg(case
      when a.item->>'source' = 'task' and a.item->>'state' = 'ready_for_review' then a.item || jsonb_build_object('person',
        coalesce((select string_agg(r->>'name', ', ') from jsonb_array_elements(app_private.task_reviewer_list((a.item->>'id')::uuid)) r), 'A project manager'))
      else a.item end order by a.n)
    from jsonb_array_elements(v->'items') with ordinality a(item, n)), '[]'::jsonb);
  if member is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'source', 'task', 'title', x.title, 'owner', x.assignee, 'dueOn', x.due_on, 'dueAt', x.due_at,
        'lane', 'actionable', 'action', 'Check the work, then accept it or send it back', 'person', x.assignee, 'state', 'ready_for_review',
        'committee', x.committee, 'overdue', coalesce(x.due_at < statement_timestamp(), x.due_on < today, false),
        'reference', app_private.work_reference(x.id))
      order by coalesce(x.due_at, (x.due_on + 1)::timestamp at time zone 'Asia/Manila') nulls last, x.id), '[]'::jsonb)
    into extra
    from (
      select w.id, w.title, w.due_on, w.due_at, coalesce(t.assignee_name, w.owner_display_name) assignee, u.name committee
      from public.work_items w
      join public.tasks t on t.work_item_id = w.id
      left join public.org_units u on u.id = coalesce(t.assigned_unit_id, w.lead_unit_id) and u.archived_at is null
      where w.term_id = p_term_id and w.kind = 'task' and w.archived_at is null
        and t.task_type = 'review_required' and t.workflow_state = 'ready_for_review' and t.assignee_id is distinct from member
        and exists (select 1 from public.terms term where term.id = w.term_id and term.state = 'active')
        and app_private.task_reviewer(w) and public.can_access_work(w.id, 'detail')
        and not exists (select 1 from jsonb_array_elements(items) i where i->>'id' = w.id::text)
      order by coalesce(w.due_at, (w.due_on + 1)::timestamp at time zone 'Asia/Manila') nulls last, w.id
      limit 50
    ) x;
    items := extra || items;
  end if;
  return jsonb_set(v, '{items}', items);
end
$$;
revoke all on function app_private.read_overview_p51(uuid) from public, anon, authenticated, service_role;
revoke all on function public.read_overview(uuid) from public, anon, authenticated, service_role;
grant execute on function public.read_overview(uuid) to authenticated;

commit;

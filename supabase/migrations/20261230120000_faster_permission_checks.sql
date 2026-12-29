-- Faster permission checks. No change to who can see or do anything: every member's answers were
-- compared before and after.
--
-- 1. Postgres 17 plans a LANGUAGE sql function again on every call when it cannot be inlined, and these
--    all have a pinned search_path. As plpgsql, each connection keeps the plan. The queries are unchanged.
-- 2. The lookups by primary key always want the same plan, so they stop being planned per value.
-- 3. The joins start from the assignment being asked about, instead of from every member and role.
-- 4. access_epoch only calls pg_catalog functions, so it can be inlined.

CREATE OR REPLACE FUNCTION app_private.access_assignment_live(p_assignment uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from app_private.effective_role_assignments a join public.roles r on r.id=a.role_id join public.term_memberships tm on tm.id=a.term_membership_id join public.members m on m.id=tm.member_id join public.terms t on t.id=tm.term_id join public.organizations o on o.id=tm.organization_id where a.id=p_assignment and a.term_id=tm.term_id and r.term_id=a.term_id and r.state='active'and a.status='active'and a.effective_from<=statement_timestamp()and a.effective_to>statement_timestamp()and tm.membership_kind='core'and tm.status='active'and tm.joined_at<=statement_timestamp()and tm.ends_at>statement_timestamp()and m.account_state='active'and t.state in('active','frozen')and o.state='active'and(statement_timestamp()at time zone'Asia/Manila')::date between t.starts_on and t.closes_on and(a.scope_type<>'unit'or exists(select 1 from public.unit_memberships d join public.org_units u on u.id=d.unit_id where d.term_membership_id=tm.id and d.unit_id=a.unit_id and d.status='active'and d.effective_from<=statement_timestamp()and d.effective_to>statement_timestamp()and u.archived_at is null))and(a.scope_type<>'work'or exists(select 1 from public.work_items w where w.id=a.work_id and w.term_id=a.term_id and w.archived_at is null)))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.work_grant_matches(g record_grants)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select g.revoked_at is null and g.starts_at<=statement_timestamp() and g.expires_at>statement_timestamp() and (
    (g.member_id is not null and exists(select 1 from public.term_memberships tm
      where tm.id=public.current_term_membership(g.term_id) and tm.member_id=g.member_id)) or
    (g.unit_id is not null and exists(select 1 from public.unit_memberships um join public.org_units u on u.id=um.unit_id
      where um.term_membership_id=public.current_term_membership(g.term_id) and um.unit_id=g.unit_id
        and um.status='active' and u.archived_at is null and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp())) or
    (g.guest_invitation_id is not null and exists(select 1 from public.guest_invitations i
      where i.id=g.guest_invitation_id and i.redeemed_by=auth.uid() and i.email=app_private.verified_google_email(auth.uid())
        and i.revoked_at is null and i.expires_at>statement_timestamp() and g.expires_at<=i.expires_at
        and app_private.active_guest_sponsor(i.sponsor_id)))
  )
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.task_manager(w work_items)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select (w.lead_unit_id is not null and public.has_capability(w.term_id,'committee.manage',w.lead_unit_id))
    or exists(select 1 from public.tasks t where t.work_item_id=w.id and t.assigned_unit_id is not null and public.has_capability(w.term_id,'committee.manage',t.assigned_unit_id))
    or public.has_work_capability(w.id,'committee.manage')
    or app_private.full_admin(w.term_id)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.full_admin(p_term uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select coalesce(public.has_capability(p_term, 'admin.configure') and public.has_capability(p_term, 'roles.manage'), false)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.task_participant(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select exists(select 1 from public.tasks t join public.term_memberships m on m.id=public.current_term_membership(t.term_id)
    where t.work_item_id=p_id and (t.assignee_id=m.member_id or exists(select 1 from public.task_collaborators c where c.work_item_id=p_id and c.member_id=m.member_id))
      and (t.assigned_unit_id is null or exists(select 1 from public.unit_memberships um join public.org_units u on u.id=um.unit_id and u.archived_at is null where um.term_membership_id=m.id and um.unit_id=t.assigned_unit_id and um.status='active' and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp())))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_authority_compute(authority uuid, expected integer, term uuid, unit uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select coalesce(app_private.readiness_authority_before_default(authority, expected, term, unit), (
    select a.term_membership_id from app_private.effective_role_assignments a
    join public.roles role on role.id = a.role_id and role.state = 'active'
    join public.role_permissions configure on configure.role_id = role.id and configure.capability = 'admin.configure' and configure.allowed_scope = 'term'
    join public.role_permissions manage on manage.role_id = role.id and manage.capability = 'roles.manage' and manage.allowed_scope = 'term'
    join public.term_memberships tm on tm.id = a.term_membership_id join public.members person on person.id = tm.member_id
    join public.terms t on t.id = a.term_id and t.state = 'active' join public.organizations o on o.id = t.organization_id and o.state = 'active'
    where a.id = authority and a.version = expected and a.term_id = term and a.scope_type = 'term' and a.status = 'active'
      and a.effective_from <= statement_timestamp() and a.effective_to > statement_timestamp()
      and tm.status = 'active' and tm.membership_kind = 'core' and tm.joined_at <= statement_timestamp() and tm.ends_at > statement_timestamp()
      and person.account_state = 'active' and person.auth_user_id is not null
      and (statement_timestamp() at time zone 'Asia/Manila')::date between t.starts_on and t.closes_on
    limit 1))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.read_task_p10(p_work_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select jsonb_build_object('id',w.id,'version',w.version,'updatedAt',greatest(w.updated_at,t.updated_at),'archivedAt',w.archived_at,'title',w.title,'summary',w.safe_summary,'body',t.body,'ownerId',w.owner_member_id,'ownerName',w.owner_display_name,
 'leadUnitId',w.lead_unit_id,'parentId',case when public.can_access_work(w.parent_work_item_id,'summary') then w.parent_work_item_id end,'dueOn',w.due_on,'dueAt',w.due_at,'originalDueOn',w.original_due_on,'originalDueAt',w.original_due_at,
 'classification',w.classification,'assigneeId',t.assignee_id,'assigneeName',t.assignee_name,'assignedUnitId',t.assigned_unit_id,'collaborators',coalesce((select jsonb_agg(member_id::text order by member_id) from public.task_collaborators where work_item_id=w.id),'[]'),
 'checklist',t.checklist,'state',t.workflow_state,'taskType',t.task_type,'blockedReason',t.blocked_reason,'evidence',t.completion_evidence,
 'overdue',t.workflow_state not in ('done','cancelled') and coalesce(w.due_at<statement_timestamp(),w.due_on<(statement_timestamp() at time zone 'Asia/Manila')::date,false),
 'canManage',exists(select 1 from public.term_memberships tm where tm.id=public.current_term_membership(w.term_id) and ((tm.member_id=w.owner_member_id and w.created_by=auth.uid()) or app_private.task_manager(w))),
 'canEdit',public.current_term_membership(w.term_id) is not null and public.can_access_work(w.id,'edit') and w.archived_at is null and exists(select 1 from public.terms where id=w.term_id and state='active'))
 from public.work_items w join public.tasks t on t.work_item_id=w.id where w.id=p_work_item_id and public.can_access_work(w.id,'detail')
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.dependency_blocked(p_successor uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.task_dependencies d join public.tasks t on t.work_item_id=d.predecessor_task_id join public.work_items w on w.id=t.work_item_id
 where d.successor_task_id=p_successor and d.removed_at is null and d.required and d.dependency_type='finish_to_start' and(t.workflow_state<>'done' or w.archived_at is not null))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.calendar_work_visible(w work_items)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select coalesce(exists (
      select 1 from public.term_memberships me
      where me.id = public.current_term_membership(w.term_id)
        and (me.member_id = w.owner_member_id
          or exists (select 1 from public.tasks t where t.work_item_id = w.id and t.assignee_id = me.member_id)
          or exists (select 1 from public.task_collaborators c where c.work_item_id = w.id and c.member_id = me.member_id)))
    or case w.kind when 'task' then app_private.task_manager(w)
         when 'deliverable' then app_private.manage_deliverable(w.term_id, w.lead_unit_id) else false end, false)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.email_current_school_address(p_membership uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select m.normalized_email from public.term_memberships tm join public.members m on m.id=tm.member_id
    join public.terms t on t.id=tm.term_id join public.organizations o on o.id=t.organization_id
  where tm.id=p_membership and tm.membership_kind='core' and tm.status='active' and m.account_state='active'
    and tm.joined_at<=statement_timestamp() and tm.ends_at>statement_timestamp() and t.state='active' and o.state='active'
    and (statement_timestamp() at time zone 'Asia/Manila')::date between t.starts_on and t.closes_on
    and app_private.is_school_identity(m.auth_user_id) and app_private.verified_google_email(m.auth_user_id)=m.normalized_email
    and m.normalized_email ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@student[.]ateneo[.]edu$'
    and exists(select 1 from app_private.effective_role_assignments a
      join public.role_permissions p on p.role_id=a.role_id and p.allowed_scope=a.scope_type
      where a.term_membership_id=tm.id and a.term_id=t.id and a.scope_type in ('term','own')
        and p.capability='workspace.read' and app_private.access_assignment_live(a.id))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.read_overview_p22(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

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
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.has_work_capability_compute(p_work_item_id uuid, p_capability text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select p_capability in ('workspace.read','committee.manage') and exists(
    select 1 from public.work_items w join app_private.effective_role_assignments a on a.work_id=w.id
    join public.role_permissions p on p.role_id=a.role_id and p.allowed_scope='work' and p.capability=p_capability
    join public.roles r on r.id=a.role_id and r.state='active'
    where w.id=p_work_item_id and a.scope_type='work' and a.term_membership_id=public.current_term_membership(w.term_id)
      and a.status='active' and a.effective_from<=statement_timestamp() and a.effective_to>statement_timestamp())
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_finance_ok(work uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.finance_revisions f join public.requests r on r.current_revision_id=f.request_revision_id join public.work_items w on w.id=r.work_item_id where f.related_deliverable_id=work and r.request_state<>'cancelled'and w.archived_at is null)
 and not exists(select 1 from public.finance_revisions f join public.requests r on r.current_revision_id=f.request_revision_id join public.work_items w on w.id=r.work_item_id left join public.financial_authorizations a on a.finance_revision_id=f.id where f.related_deliverable_id=work and r.request_state<>'cancelled'and w.archived_at is null and(a.id is null or app_private.financial_authorization_state(a)<>'valid'or exists(select 1 from public.budget_entries where authorization_id=a.id and kind='release')or exists(select 1 from public.actual_finance_records ar where ar.request_id=f.request_id and not exists(select 1 from public.actual_finance_events e where e.record_id=ar.id))))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_publicity_ok(work uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.publicity_reviews p join public.requests r on r.current_revision_id=p.request_revision_id join public.work_items w on w.id=r.work_item_id where p.related_deliverable_id=work and r.request_state<>'cancelled'and w.archived_at is null)
 and not exists(select 1 from public.publicity_reviews p join public.requests r on r.current_revision_id=p.request_revision_id join public.work_items w on w.id=r.work_item_id left join public.publicity_approvals a on a.publicity_review_id=p.id where p.related_deliverable_id=work and r.request_state<>'cancelled'and w.archived_at is null and(a.id is null or app_private.publicity_approval_state(a)<>'approved'or app_private.publicity_finance_state(p)='pending'))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_material(w work_items, d deliverables)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select encode(sha256(convert_to(jsonb_build_object('title',w.title,'summary',w.safe_summary,'owner',w.owner_member_id,'lead',w.lead_unit_id,'classification',w.classification,'dueOn',w.due_on,'dueAt',w.due_at,'body',d.body,'outcome',d.outcome,'criteria',d.acceptance_criteria,'criteriaRevision',d.criteria_revision,'types',d.work_types,'financeRequired',d.finance_required,'publicityRequired',d.publicity_required)::text,'UTF8')),'hex')
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.read_people_options(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  with roster as materialized (
    select tm.id membership_id, m.id member_id, m.display_name,
      (m.auth_user_id is not null and m.account_state = 'active') signed_in
    from public.read_directory(p_term_id) d
    join public.members m on m.id = d.member_id
    join public.term_memberships tm on tm.member_id = m.id and tm.term_id = p_term_id
      and tm.membership_kind = 'core' and tm.status = 'active'),
  seat as (
    select distinct on (s.membership_id) s.membership_id, r.name position, p.tier
    from app_private.tedx_seats s
    join roster x on x.membership_id = s.membership_id
    join app_private.tedx_positions p on p.role_id = s.role_id
    join public.roles r on r.id = s.role_id
    where s.term_id = p_term_id and not s.revoked and s.ends_at > statement_timestamp()
    order by s.membership_id, case p.tier when 'leadership' then 0 when 'head' then 1 else 2 end, s.starts_at, s.id),
  placement as (
    select distinct on (um.term_membership_id, u.id) um.term_membership_id membership_id, u.id unit_id, u.code, u.name,
      (um.deployment_type = 'head') head
    from public.unit_memberships um
    join roster x on x.membership_id = um.term_membership_id
    join public.org_units u on u.id = um.unit_id and u.archived_at is null
    where um.term_id = p_term_id and um.status = 'active'
      and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp()
    order by um.term_membership_id, u.id, (um.deployment_type = 'head') desc),
  units as (
    select membership_id,
      jsonb_agg(code order by head desc, name, unit_id) codes,
      jsonb_agg(name order by head desc, name, unit_id) names
    from placement group by membership_id)
  select coalesce(jsonb_agg(jsonb_build_object(
      'membershipId', r.membership_id, 'memberId', r.member_id, 'name', r.display_name,
      'committeeCodes', coalesce(units.codes, '[]'::jsonb), 'committeeNames', coalesce(units.names, '[]'::jsonb),
      'position', seat.position, 'tier', seat.tier, 'signedIn', r.signed_in)
    order by r.display_name, r.membership_id), '[]'::jsonb)
  from roster r
  left join seat on seat.membership_id = r.membership_id
  left join units on units.membership_id = r.membership_id
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.task_pm_review(w work_items)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select exists (select 1 from public.tasks t where t.work_item_id = w.id and t.task_type = 'review_required' and t.workflow_state = 'ready_for_review')
    and app_private.full_admin(w.term_id)
    and app_private.task_reviewer(w)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.read_task_p14(p_work_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select item||jsonb_build_object('contributionId',(select work_item_id from public.contributions where work_item_id=p_work_item_id))from(select app_private.read_task_p10(p_work_item_id)as item)s where item is not null
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.task_options_before_parents(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select jsonb_build_object('actorId',m.member_id,'members',coalesce((select jsonb_agg(jsonb_build_object('id',person.id,'name',person.display_name) order by person.display_name,person.id)
 from public.members person join public.term_memberships mt on mt.member_id=person.id where mt.term_id=p_term_id and mt.status='active' and person.account_state='active' and mt.joined_at<=statement_timestamp() and mt.ends_at>statement_timestamp() and (person.id=m.member_id or public.has_capability(p_term_id,'directory.read'))),'[]'),
 'units',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'canManage',coalesce(public.has_capability(p_term_id,'committee.manage',u.id),false) or app_private.full_admin(p_term_id))order by u.name,u.id)from public.org_units u where u.term_id=p_term_id and u.archived_at is null),'[]'))
 from public.term_memberships m where m.id=public.current_term_membership(p_term_id) and public.has_capability(p_term_id,'workspace.read')
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.manage_deliverable(p_term uuid, p_unit uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select p_unit is not null and (public.has_capability(p_term,'committee.manage',p_unit) or app_private.full_admin(p_term))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.calendar_editor(term uuid, visibility text, unit uuid, owner uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.term_memberships tm join public.terms t on t.id=tm.term_id where tm.id=public.current_term_membership(term)and tm.membership_kind='core'and t.state='active'and public.has_capability(term,'workspace.read')and case visibility when 'core'then public.has_capability(term,'admin.configure')when 'unit'then unit is not null and public.has_capability(term,'committee.manage',unit)when 'restricted'then tm.member_id=owner else false end)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.work_reference(id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select jsonb_build_object('value',r.reference_text,'termId',r.term_id,'termLabel',t.label)
 from public.work_references r join public.terms t on t.id=r.term_id where r.work_item_id=$1 and public.can_access_work(r.work_item_id,'summary')
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.committee_setup_json(p_term uuid, p_unit uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  with state as (select app_private.committee_setup_state(p_term, p_unit) items),
  heads as (select h.member_id, h.display_name, h.signed_in from app_private.committee_setup_all_heads(p_term, p_unit) h),
  rows as (
    select i.value || jsonb_build_object('taskId', s.work_item_id, 'taskState', t.workflow_state,
        'people', case when s.work_item_id is null then '[]'::jsonb else coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.lead desc, x.name, x.id) from (
            select m.id, m.display_name name, true lead from public.members m where m.id = t.assignee_id
            union all
            select m.id, m.display_name, false from public.task_collaborators c join public.members m on m.id = c.member_id
            where c.work_item_id = s.work_item_id and c.member_id is distinct from t.assignee_id) x), '[]'::jsonb) end) item,
      i.ordinality n, (i.value->>'applies')::boolean applies, (i.value->>'done')::boolean done
    from state cross join lateral jsonb_array_elements(state.items) with ordinality i
      left join app_private.committee_setup_tasks s on s.term_id = p_term and s.unit_id = p_unit and s.item_key = i.value->>'key'
      left join public.tasks t on t.work_item_id = s.work_item_id
  )
  select jsonb_build_object('unitId', u.id, 'code', u.code, 'name', u.name, 'delivery', u.delivery_committee,
    'mode', case when (select count(*) from heads) > 1 then 'shared' else 'solo' end,
    'heads', coalesce((select jsonb_agg(jsonb_build_object('id', h.member_id, 'name', h.display_name, 'signedIn', h.signed_in)
      order by h.display_name, h.member_id) from heads h), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(r.item - 'applies' order by r.n) from rows r where r.applies), '[]'::jsonb),
    'done', (select count(*) from rows r where r.applies and r.done),
    'total', (select count(*) from rows r where r.applies))
  from public.org_units u where u.id = p_unit and u.term_id = p_term and u.archived_at is null
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.client_state_json(p_membership uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select jsonb_build_object('installed',coalesce(s.installed_at is not null,false),'tutorialStep',coalesce(s.tutorial_step,0),
    'tutorialDone',coalesce(s.tutorial_done_at is not null,false),'tutorialVersion',coalesce(s.tutorial_version,0),
    'nudge',(select n.kind from app_private.member_nudges n where n.term_membership_id=p_membership and n.kind<>'sign_in'
      and n.created_at>statement_timestamp()-interval '7 days' and app_private.member_nudge_open(p_membership,n.kind)
      order by n.created_at desc,n.id limit 1),
    'setupStep',coalesce(s.setup_step,0),'setupDone',coalesce(s.setup_done_at is not null,false),
    'committee',coalesce(seat.unit_name,unit.unit_name),'position',seat.role_name,
    'reachDismissedAt',s.reach_dismissed_at,'calendarAdded',coalesce(s.calendar_added_at is not null,false))
  from (select 1) one
    left join app_private.member_client_state s on s.term_membership_id=p_membership
    left join lateral (
      select r.name role_name,u.name unit_name
      from app_private.tedx_seats ts join app_private.tedx_positions p on p.role_id=ts.role_id
        join public.roles r on r.id=ts.role_id left join public.org_units u on u.id=p.unit_id
      where ts.membership_id=p_membership and not ts.revoked and ts.ends_at>statement_timestamp()
      order by case p.tier when 'leadership' then 0 when 'head' then 1 else 2 end,ts.starts_at,ts.id limit 1) seat on true
    left join lateral (
      select u.name unit_name
      from public.unit_memberships d join public.org_units u on u.id=d.unit_id and u.archived_at is null
      where d.term_membership_id=p_membership and d.status='active' and d.effective_to>statement_timestamp()
      order by case d.deployment_type when 'head' then 0 else 1 end,d.effective_from,d.id limit 1) unit on true
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_is_default(p_policy uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select p_policy is not null and exists (select 1 from app_private.readiness_default_policies where policy_id = p_policy)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.deliverable_summary_p08(w work_items, d deliverables)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select jsonb_build_object('id',w.id,'termId',w.term_id,'title',w.title,'summary',w.safe_summary,
    'owner',jsonb_build_object('id',w.owner_member_id,'name',w.owner_display_name,
      'active',exists(select 1 from public.members m join public.term_memberships tm on tm.member_id=m.id and tm.term_id=w.term_id
        where m.id=w.owner_member_id and m.account_state='active' and tm.status='active' and tm.joined_at<=statement_timestamp() and tm.ends_at>statement_timestamp())),
    'leadUnit',(select jsonb_build_object('id',id,'name',name) from public.org_units where id=w.lead_unit_id),
    'supportingUnits',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) order by u.name,u.id)
      from public.deliverable_units du join public.org_units u on u.id=du.unit_id where du.work_item_id=w.id and u.id is distinct from w.lead_unit_id),'[]'::jsonb),
    'phase',d.phase_key,'dueAt',w.due_at,'dueOn',w.due_on,'originalDueAt',w.original_due_at,'originalDueOn',w.original_due_on,
    'overdue',coalesce(w.due_at<statement_timestamp(),w.due_on<(statement_timestamp() at time zone 'Asia/Manila')::date,false),
    'blocked',d.is_blocked,'blocker',d.safe_blocker_summary,
    'readiness',case when d.is_blocked then 'blocked_provisional' else 'pending_gate_verification' end,
    'nextAction',case when not exists(select 1 from public.members m join public.term_memberships tm on tm.member_id=m.id and tm.term_id=w.term_id
      where m.id=w.owner_member_id and m.account_state='active' and tm.status='active' and tm.joined_at<=statement_timestamp() and tm.ends_at>statement_timestamp())
      then 'Confirm a new accountable owner.' when d.is_blocked then 'Ask the owner to resolve the recorded blocker.' else 'Confirm acceptance criteria and required reviews with the owner.' end,
    'gates',jsonb_build_object('finance','pending_assessment','publicity','pending_assessment','acceptance','pending_definition'),
    'updatedAt',greatest(w.updated_at,d.updated_at),'archivedAt',w.archived_at,'version',w.version)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_exception(w work_items, d deliverables, t work_items, p deliverable_readiness_policies)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.deliverable_scope_exceptions e join public.tasks task on task.work_item_id=e.task_id where e.work_item_id=w.id and e.task_id=t.id and e.task_version=t.version and e.criteria_revision=d.criteria_revision and e.policy_id=p.id and task.task_type='ordinary'and not exists(select 1 from public.contributions where work_item_id=t.id)and app_private.readiness_authority(e.authority_id,e.authority_version,w.term_id,w.lead_unit_id)is not null)
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.readiness_authority_stamp_compute(authority uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select encode(sha256(convert_to(jsonb_build_object('assignment',to_jsonb(a),'role',to_jsonb(r),'permissions',(select jsonb_agg(to_jsonb(p)order by p.id)from public.role_permissions p where p.role_id=r.id),'membership',to_jsonb(tm),'personVersion',to_jsonb(m)->'version','deployments',(select jsonb_agg(to_jsonb(d)order by d.id)from public.unit_memberships d where d.term_membership_id=tm.id),'workspace',(select jsonb_agg(jsonb_build_array(wa.id,wa.version,wr.id,wr.version,wp.id,wp.version)order by wa.id,wp.id)from app_private.effective_role_assignments wa join public.roles wr on wr.id=wa.role_id join public.role_permissions wp on wp.role_id=wr.id and wp.capability='workspace.read'where wa.term_membership_id=tm.id))::text,'UTF8')),'hex')from app_private.effective_role_assignments a join public.roles r on r.id=a.role_id join public.term_memberships tm on tm.id=a.term_membership_id join public.members m on m.id=tm.member_id where a.id=authority
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.calendar_visible(w work_items, e calendar_events)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select w.archived_at is null and(
 (e.visibility='core'and public.has_capability(w.term_id,'workspace.read'))or
 (e.visibility='unit'and public.has_capability(w.term_id,'workspace.read')and exists(select 1 from public.unit_memberships d join public.org_units u on u.id=d.unit_id where d.term_membership_id=public.current_term_membership(w.term_id)and d.unit_id=w.lead_unit_id and d.status='active'and d.effective_from<=statement_timestamp()and d.effective_to>statement_timestamp()and u.archived_at is null))or
 public.can_access_work(w.id,'detail'))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.committee_setup_manager(p_term uuid, p_unit uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select exists(select 1 from public.org_units u where u.id = p_unit and u.term_id = p_term and u.archived_at is null)
    and (coalesce(public.has_capability(p_term, 'committee.manage', p_unit), false) or app_private.full_admin(p_term))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.task_review_route(p_work_item_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select case when exists (select 1 from app_private.task_review_heads(p_work_item_id)) then 'head' else 'pm' end
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.member_reminders_on(p_membership uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select not exists(select 1 from public.notification_preferences np where np.membership_id=p_membership and np.mode='mute')
    and (exists(select 1 from app_private.email_digest_preferences pr where pr.membership_id=p_membership
        and pr.opted_at is not null and pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash)
      or exists(select 1 from app_private.telegram_links l where l.membership_id=p_membership and l.state='linked'))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.task_reviewer_list(p_work_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

  select coalesce(jsonb_agg(jsonb_build_object('id', x.member_id, 'name', x.display_name) order by x.display_name, x.member_id), '[]'::jsonb)
  from (
    select * from app_private.task_review_heads(p_work_item_id)
    union all
    select * from app_private.task_review_pms(p_work_item_id) where app_private.task_review_route(p_work_item_id) = 'pm'
    order by 2, 1 limit 5
  ) x
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.handoff_member(p_term uuid, p_member uuid, p_unit uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.term_memberships tm join public.members m on m.id=tm.member_id and m.account_state='active'where tm.term_id=p_term and tm.member_id=p_member and tm.membership_kind='core'and tm.status='active'and tm.joined_at<=statement_timestamp()and tm.ends_at>statement_timestamp()
 and(p_unit is null or exists(select 1 from public.unit_memberships um join public.org_units u on u.id=um.unit_id and u.archived_at is null where um.term_membership_id=tm.id and um.unit_id=p_unit and um.status='active'and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp())))
  );
end
$function$;

CREATE OR REPLACE FUNCTION app_private.request_contact_active(t request_types, membership uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  return (

 select exists(select 1 from public.term_memberships m join public.members p on p.id=m.member_id join public.unit_memberships u on u.term_membership_id=m.id
 where m.id=membership and m.term_id=t.term_id and m.membership_kind='core' and m.status='active' and m.joined_at<=statement_timestamp() and m.ends_at>statement_timestamp() and p.account_state='active'
 and u.unit_id=t.receiving_unit_id and u.status='active' and u.effective_from<=statement_timestamp() and u.effective_to>statement_timestamp() and u.deployment_type in('head','primary_contact','backup_contact'))
  );
end
$function$;

create or replace function app_private.access_epoch() returns text language sql stable as $function$
  select coalesce(nullif(pg_catalog.current_setting('app.access_epoch', true), ''), '0') || '@' || pg_catalog.statement_timestamp()::text
$function$;
alter function app_private.access_epoch() reset all;
alter function app_private.access_base_live(uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.has_capability_compute(uuid,text,uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.readiness_authority_before_default(uuid,integer,uuid,uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.readiness_authority_compute(uuid,integer,uuid,uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.access_assignment_live(uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.access_custody_root(uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.access_lineage_compute(uuid,uuid[]) set plan_cache_mode to 'force_generic_plan';
alter function app_private.current_term_membership_compute(uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.has_work_capability_compute(uuid,text) set plan_cache_mode to 'force_generic_plan';
alter function app_private.email_current_school_address(uuid) set plan_cache_mode to 'force_generic_plan';
alter function app_private.access_base_live(uuid) set join_collapse_limit to '1';
alter function app_private.access_assignment_live(uuid) set join_collapse_limit to '1';
alter function app_private.readiness_authority_before_default(uuid,integer,uuid,uuid) set join_collapse_limit to '1';
alter function app_private.readiness_authority_compute(uuid,integer,uuid,uuid) set join_collapse_limit to '1';
alter function app_private.access_custody_root(uuid) set join_collapse_limit to '1';
alter function app_private.email_current_school_address(uuid) set join_collapse_limit to '1';

-- 5. A connection that stalls halfway through a request gives its place back after 15 seconds, instead
--    of holding one of the five in the pool.
alter role authenticator set idle_in_transaction_session_timeout = '15s';

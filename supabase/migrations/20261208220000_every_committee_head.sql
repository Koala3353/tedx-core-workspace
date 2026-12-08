-- Every head shows, not just the first one who signed in (PM report, 2026-12-08: the Today
-- "Committee setup" overview showed "External Relations · CJ" and only offered "Message CJ", though
-- Trisha and Madi co-head it). Cause: the reads behind committee heads and contacts only listed
-- people whose account is active, so heads who were invited but have not signed in yet vanished
-- from every "who leads this" display.
--
-- Changes (reads only, no table or data changes):
--   app_private.lead_directory          New. read_directory plus invited (not yet signed-in) core
--                                       members who hold an active head, main contact or backup
--                                       contact placement in a live committee. Same directory.read gate.
--   public.read_coordination_board      Committee people come from lead_directory; each person gains
--                                       signedIn. Feeds committee pages, Team/Committees, Who do I ask,
--                                       Help, request catalog and war room.
--   app_private.read_people_directory_before_visibility
--                                       Same source, plus signedIn, so a contact sheet (People) opens
--                                       for every head, including invited ones.
--   app_private.p46_read_read_process_contacts
--                                       "Who handles what" main and backup contacts include invited ones.
--   app_private.committee_setup_all_heads
--                                       New. Every current head of a committee, signed in or not.
--   app_private.committee_setup_json    heads lists every current head with signedIn; mode is shared
--                                       when the committee has more than one head; each item gains
--                                       people (the linked task's assignee then collaborators).
-- Task assignment, reviews, routing and hand-off receivers still use only signed-in people
-- (app_private.committee_setup_heads and the existing routing functions are unchanged): an invited
-- head cannot act until they sign in. Existing fields keep their names and shapes.
begin;

create function app_private.lead_directory(p_term uuid)
returns table(member_id uuid, display_name text, signed_in boolean)
language sql stable security definer set search_path = '' as $$
  select d.member_id, d.display_name, m.auth_user_id is not null
  from public.read_directory(p_term) d join public.members m on m.id = d.member_id
  union all
  select m.id, m.display_name, false
  from public.members m join public.term_memberships tm on tm.member_id = m.id and tm.organization_id = m.organization_id
  where public.has_capability(p_term, 'directory.read') and tm.term_id = p_term
    and tm.membership_kind = 'core' and tm.status = 'active' and m.account_state = 'invited'
    and tm.joined_at <= statement_timestamp() and tm.ends_at > statement_timestamp()
    and exists(select 1 from public.unit_memberships um join public.org_units u on u.id = um.unit_id and u.archived_at is null
      where um.term_membership_id = tm.id and um.deployment_type in ('head', 'primary_contact', 'backup_contact')
        and um.status = 'active' and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp())
$$;
revoke all on function app_private.lead_directory(uuid) from public, anon, authenticated, service_role;

create or replace function app_private.read_people_directory_before_visibility(p_term_id uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.member_id, 'name', d.display_name, 'signedIn', d.signed_in,
    'contact', case when m.normalized_email like '%@student.ateneo.edu' then m.normalized_email end,
    'units', coalesce((select jsonb_agg(x.name order by x.name) from (
      select distinct u.name from public.unit_memberships um
      join public.org_units u on u.id=um.unit_id and u.archived_at is null
      where um.term_membership_id=tm.id and um.status='active'
        and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp()
    ) x),'[]'::jsonb),
    'roles', coalesce((select jsonb_agg(x.name order by x.name) from (
      select distinct r.name from app_private.effective_role_assignments a join public.roles r on r.id=a.role_id
      where a.term_membership_id=tm.id and a.status='active' and r.state='active'
        and a.effective_from<=statement_timestamp() and a.effective_to>statement_timestamp()
        and (a.unit_id is null or exists(select 1 from public.unit_memberships um
          join public.org_units u on u.id=um.unit_id and u.archived_at is null
          where um.term_membership_id=tm.id and um.unit_id=a.unit_id and um.status='active'
            and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp()))
    ) x),'[]'::jsonb),
    'skills',case when p.share_skills then p.skills end,
    'pronunciation',case when p.share_pronunciation then p.pronunciation end,
    'affiliation',case when p.share_affiliation then tm.affiliation_tag end,
    'course', case when p.share_course then p.course end,
    'year', case when p.share_year_level then p.year_level end,
    'phone', case when p.share_phone then p.phone end,
    'externalContact', case when p.share_external_contact then p.external_contact end,
    'messenger', case when coalesce(p.share_messenger,true) then p.messenger end,
    'telegram', case when coalesce(p.share_telegram,true) then p.telegram end
  ) order by d.display_name,d.member_id),'[]'::jsonb)
  from app_private.lead_directory(p_term_id) d
  join public.members m on m.id=d.member_id
  join public.term_memberships tm on tm.member_id=d.member_id and tm.term_id=p_term_id
  left join public.private_profiles p on p.member_id=d.member_id
$function$;

create or replace function app_private.p46_read_read_process_contacts(p_term_id uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,
    'primary', coalesce((select jsonb_agg(jsonb_build_object('id',x.member_id,'name',x.display_name) order by x.display_name,x.member_id)
      from (select distinct d.member_id,d.display_name from public.unit_memberships um
        join app_private.lead_directory(p_term_id) d on d.member_id=(select tm.member_id from public.term_memberships tm where tm.id=um.term_membership_id)
        where um.unit_id=u.id and um.deployment_type='primary_contact' and um.status='active'
          and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp()) x),'[]'::jsonb),
    'backup', coalesce((select jsonb_agg(jsonb_build_object('id',x.member_id,'name',x.display_name) order by x.display_name,x.member_id)
      from (select distinct d.member_id,d.display_name from public.unit_memberships um
        join app_private.lead_directory(p_term_id) d on d.member_id=(select tm.member_id from public.term_memberships tm where tm.id=um.term_membership_id)
        where um.unit_id=u.id and um.deployment_type='backup_contact' and um.status='active'
          and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp()) x),'[]'::jsonb)
  ) order by u.name,u.id),'[]'::jsonb)
  from public.org_units u where u.term_id=p_term_id and u.archived_at is null
    and public.has_capability(p_term_id,'directory.read')
$function$;

-- Every current head of the committee, signed in or not (display only; tasks use committee_setup_heads).
create function app_private.committee_setup_all_heads(p_term uuid, p_unit uuid)
returns table(member_id uuid, display_name text, signed_in boolean)
language sql stable security definer set search_path = '' as $$
  select distinct on (m.id) m.id, m.display_name, m.account_state = 'active' and m.auth_user_id is not null
  from public.unit_memberships d
    join public.term_memberships tm on tm.id = d.term_membership_id and tm.status = 'active'
      and tm.joined_at <= statement_timestamp() and tm.ends_at > statement_timestamp()
    join public.members m on m.id = tm.member_id and m.account_state in ('active', 'invited')
  where d.term_id = p_term and d.unit_id = p_unit and d.deployment_type = 'head' and d.status = 'active'
    and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
  order by m.id
$$;
revoke all on function app_private.committee_setup_all_heads(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function app_private.committee_setup_json(p_term uuid, p_unit uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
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
$$;

create or replace function public.read_coordination_board(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  directory boolean;
  admin boolean;
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
  result jsonb;
begin
  if p_term_id is null or not public.has_capability(p_term_id, 'workspace.read') then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  directory := public.has_capability(p_term_id, 'directory.read');
  admin := public.has_capability(p_term_id, 'admin.configure');

  with visible_people as materialized (
    -- lead_directory: read_directory (directory.read check, active-membership rules) plus heads and
    -- contacts who were invited but have not signed in yet, so every head shows.
    select d.member_id, d.display_name, d.signed_in, tm.id as membership_id,
      case when m.normalized_email like '%@student.ateneo.edu' then m.normalized_email end as contact
    from app_private.lead_directory(p_term_id) d
    join public.members m on m.id = d.member_id
    join public.term_memberships tm on tm.member_id = d.member_id and tm.term_id = p_term_id
    where directory
  ), deployments as materialized (
    select um.unit_id, p.member_id, p.display_name, p.contact, p.signed_in,
      min(case um.deployment_type when 'head' then 0 when 'primary_contact' then 1 when 'backup_contact' then 2 else 3 end) as rank
    from visible_people p
    join public.unit_memberships um on um.term_membership_id = p.membership_id
    where um.status = 'active' and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp()
    group by um.unit_id, p.member_id, p.display_name, p.contact, p.signed_in
  ), units as (
    select u.* from public.org_units u where u.term_id = p_term_id and u.archived_at is null
  ), work as materialized (
    select w.id, w.title, w.lead_unit_id, w.owner_member_id, w.owner_display_name, w.due_on, w.due_at,
      d.phase_key, d.workflow_state, d.is_blocked
    from public.work_items w join public.deliverables d on d.work_item_id = w.id
    where w.term_id = p_term_id and w.kind = 'deliverable' and w.archived_at is null
      and d.workflow_state <> 'cancelled' and public.can_access_work(w.id, 'summary')
    order by coalesce(w.due_on, (w.due_at at time zone 'Asia/Manila')::date) nulls last, w.id
    limit 500
  )
  select jsonb_build_object(
    'today', today,
    'refreshedAt', statement_timestamp(),
    'units', coalesce((select jsonb_agg(jsonb_build_object(
        'id', u.id, 'code', u.code, 'name', u.name, 'delivery', u.delivery_committee,
        'canNudge', admin or public.has_capability(p_term_id, 'committee.manage', u.id),
        'people', coalesce((select jsonb_agg(jsonb_build_object('id', x.member_id, 'name', x.display_name,
            'contact', x.contact, 'signedIn', x.signed_in, 'role', case x.rank when 0 then 'head' when 1 then 'primary_contact' when 2 then 'backup_contact' else 'member' end)
            order by x.rank, x.display_name, x.member_id)
          from deployments x where x.unit_id = u.id), '[]'::jsonb),
        'services', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'label', t.label, 'need', t.need) order by t.label, t.id)
          from public.request_types t
          where t.term_id = p_term_id and t.receiving_unit_id = u.id and app_private.request_route_ready(t)), '[]'::jsonb)
      ) order by u.name, u.id) from units u), '[]'::jsonb),
    'deliverables', coalesce((select jsonb_agg(jsonb_build_object(
        'id', w.id, 'title', w.title, 'unitId', w.lead_unit_id,
        'supportingUnitIds', coalesce((select jsonb_agg(du.unit_id order by du.unit_id) from public.deliverable_units du
          where du.work_item_id = w.id and du.unit_id is distinct from w.lead_unit_id), '[]'::jsonb),
        'ownerId', w.owner_member_id, 'ownerName', w.owner_display_name,
        'ownerContact', (select p.contact from visible_people p where p.member_id = w.owner_member_id),
        'dueOn', coalesce(w.due_on, (w.due_at at time zone 'Asia/Manila')::date), 'dueAt', w.due_at,
        'phase', w.phase_key, 'state', w.workflow_state, 'blocked', w.is_blocked,
        'tasksDone', c.done, 'tasksTotal', c.total,
        -- Waiting on another committee: a required step owned elsewhere is unfinished, a package
        -- handed to this deliverable is still waiting, or an ask for help is not yet agreed.
        'waiting', exists(
            select 1 from public.work_items tw
            join public.task_dependencies dep on dep.successor_task_id = tw.id
            join public.work_items pw on pw.id = dep.predecessor_task_id
            join public.tasks pt on pt.work_item_id = pw.id
            left join public.work_items pp on pp.id = pw.parent_work_item_id
            where tw.parent_work_item_id = w.id and tw.archived_at is null and dep.removed_at is null and dep.required
              and dep.dependency_type = 'finish_to_start' and (pt.workflow_state <> 'done' or pw.archived_at is not null)
              and coalesce(pt.assigned_unit_id, pw.lead_unit_id, pp.lead_unit_id) is distinct from w.lead_unit_id
          ) or exists(
            select 1 from public.handoffs h join public.work_items tw on tw.id = h.next_task_id
            where tw.parent_work_item_id = w.id and h.state in ('proposed', 'changes_requested')
          ) or exists(
            select 1 from public.synergy_agreements s where s.parent_work_item_id = w.id and s.state in ('proposed', 'countered')
          )
      ) order by coalesce(w.due_on, (w.due_at at time zone 'Asia/Manila')::date) nulls last, w.id)
      from work w
      cross join lateral (
        select (count(*) filter (where t.workflow_state = 'done'))::integer as done, count(*)::integer as total
        from public.work_items tw join public.tasks t on t.work_item_id = tw.id
        where tw.parent_work_item_id = w.id and tw.archived_at is null and t.workflow_state <> 'cancelled'
      ) c), '[]'::jsonb),
    'asks', coalesce((select jsonb_agg(q.item order by q.due_on nulls last, q.id) from (
        select s.id, r.due_on, jsonb_build_object('id', s.id, 'kind', 'agreement', 'fromUnitId', s.requester_unit_id,
          'toUnitId', s.receiver_unit_id, 'title', r.output, 'dueOn', r.due_on, 'state', s.state,
          'href', '/working-together/' || s.id) as item
        from public.synergy_agreements s
        join public.agreement_revisions r on r.agreement_id = s.id and r.revision = s.current_revision
        where s.term_id = p_term_id and public.can_access_work(s.parent_work_item_id, 'summary')
          and (s.state in ('proposed', 'countered') or (s.state = 'accepted' and exists(
            select 1 from public.contributions c join public.tasks t on t.work_item_id = c.work_item_id
            join public.work_items cw on cw.id = c.work_item_id
            where c.agreement_id = s.id and cw.archived_at is null and t.workflow_state not in ('done', 'cancelled'))))
        union all
        select h.id, hr.due_on, jsonb_build_object('id', h.id, 'kind', 'handoff',
          'fromUnitId', coalesce(st.assigned_unit_id, sw.lead_unit_id, pw.lead_unit_id), 'toUnitId', h.receiver_unit_id,
          'title', hr.output, 'dueOn', hr.due_on, 'state', h.state, 'href', '/working-together/handoffs/' || h.id)
        from public.handoffs h
        join public.handoff_revisions hr on hr.handoff_id = h.id and hr.revision = h.current_revision
        join public.work_items sw on sw.id = h.source_task_id
        join public.tasks st on st.work_item_id = sw.id
        left join public.work_items pw on pw.id = sw.parent_work_item_id
        where h.term_id = p_term_id and h.state in ('proposed', 'changes_requested')
          and public.can_access_work(h.source_task_id, 'summary')
        limit 300
      ) q), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

commit;

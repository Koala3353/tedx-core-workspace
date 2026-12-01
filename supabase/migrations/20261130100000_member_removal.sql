-- Member removal (owner decision: "End membership, keep history").
--
-- remove_member ends a person's core membership for the term:
--   * Access stops at once. term_memberships.status becomes 'revoked', and every authorization path
--     (current_term_membership, resolve_auth_context, access_base_live, has_capability) requires
--     status 'active', so their next request is denied on every device. Auth sessions are not
--     touched: the account may belong to other terms, and a session without a live membership
--     authorizes nothing.
--   * Positions end: live tedx seats are revoked with their grants and committee deployments (same
--     steps as set_member_position), and other active committee deployments are revoked.
--   * Open tasks and deliverables they own keep their owner (attribution and history stay; a work
--     item always has an owner) and are flagged for reassignment. Each flag writes an audit event on
--     the item and an in-app notification to the heads of its committee. A flag clears by itself
--     when a head reassigns the item, or when the member is restored.
--   * Nothing is deleted. Removals and restorations are append-only history.
-- restore_member undoes it within the same term: membership back to its previous status, revoked
-- seats revived through the existing seat machinery (skipped when the position no longer exists or
-- is held again), other deployments reactivated.
--
-- Gate: same as Team setup (app_private.roster_manager: roles.manage or admin.configure). Removing or
-- restoring someone with an admin, leadership or head position, an admin capability or a head
-- deployment needs a full admin (admin.configure and roles.manage), like set_member_position.
-- Nobody can remove themselves. Removal is blocked (command_dependency_blocked) while the person is
-- a contact for a live request type or a current reviewer on an open request; preview_member_removal
-- lists those so they can be handed over first.
--
-- Errors: command_permission_denied / role_not_allowed (42501), command_validation_failed /
-- member_not_on_roster / member_not_removed (22023), command_stale_version (40001),
-- command_dependency_blocked (55000).
begin;

create table app_private.member_removals (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  membership_id uuid not null references public.term_memberships(id),
  previous_status text not null check (previous_status in ('active', 'pending')),
  removed_by uuid not null references public.term_memberships(id),
  removed_at timestamptz not null default statement_timestamp(),
  reason text check (reason is null or length(reason) between 1 and 500),
  seat_ids uuid[] not null default '{}',
  deployment_ids uuid[] not null default '{}'
);
create index member_removals_term_idx on app_private.member_removals(term_id, membership_id, removed_at desc);
create index member_removals_membership_idx on app_private.member_removals(membership_id);
create index member_removals_removed_by on app_private.member_removals(removed_by);

create table app_private.member_restorations (
  removal_id uuid primary key references app_private.member_removals(id),
  restored_by uuid not null references public.term_memberships(id),
  restored_at timestamptz not null default statement_timestamp(),
  reason text check (reason is null or length(reason) between 1 and 500),
  restored_seat_ids uuid[] not null default '{}',
  skipped_seat_ids uuid[] not null default '{}'
);
create index member_restorations_restored_by on app_private.member_restorations(restored_by);

-- Work owned by the removed member at removal time. The flag is live while the item is still owned
-- by that member and the removal has not been undone.
create table app_private.member_removal_work (
  removal_id uuid not null references app_private.member_removals(id),
  work_item_id uuid not null references public.work_items(id),
  owner_member_id uuid not null references public.members(id),
  heads_notified integer not null default 0 check (heads_notified >= 0),
  primary key (removal_id, work_item_id)
);
create index member_removal_work_item_idx on app_private.member_removal_work(work_item_id);
create index member_removal_work_owner_idx on app_private.member_removal_work(owner_member_id);

do $$
declare relation text;
begin
  foreach relation in array array['member_removals','member_restorations','member_removal_work'] loop
    execute format('alter table app_private.%I enable row level security', relation);
    execute format('alter table app_private.%I force row level security', relation);
    execute format('revoke all on app_private.%I from public,anon,authenticated,service_role', relation);
    execute format('create trigger immutable_%I before update or delete on app_private.%I for each row execute function app_private.request_history_guard()', relation, relation);
  end loop;
end $$;

insert into app_private.disposition_sources(source_key,category,scope_kind,key_columns,query_sql,structure_hash,preserve)
select 'app_private.'||source,category,'term',key_columns,
  format('select app_private.disposition_key(%L,array[%s]) target_hash,
    %L category,null::uuid root_id,app_private.retention_is_held($1,%L,null::uuid,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.%I x %s',
    'app_private.'||source,
    (select string_agg(format('x.%I::text',k),',' order by o) from unnest(key_columns) with ordinality u(k,o)),
    category,category,source,scope_sql),
  app_private.disposition_structure('app_private.'||source),false
from (values
  ('member_removals','security',array['id'],'where x.term_id=$1'),
  ('member_restorations','security',array['removal_id'],'join app_private.member_removals r on r.id=x.removal_id where r.term_id=$1'),
  ('member_removal_work','security',array['removal_id','work_item_id'],'join app_private.member_removals r on r.id=x.removal_id where r.term_id=$1')
) definitions(source,category,key_columns,scope_sql)
on conflict(source_key) do update set category=excluded.category,scope_kind=excluded.scope_kind,key_columns=excluded.key_columns,
  query_sql=excluded.query_sql,structure_hash=excluded.structure_hash,preserve=excluded.preserve;

-- Latest removal of a membership that has not been undone.
create function app_private.member_removal_open(p_membership uuid) returns app_private.member_removals
language plpgsql stable security definer set search_path = '' as $$
declare r app_private.member_removals;
begin
  select x.* into r from app_private.member_removals x
    where x.membership_id = p_membership
      and not exists (select 1 from app_private.member_restorations y where y.removal_id = x.id)
    order by x.removed_at desc, x.id limit 1;
  return r;
end;
$$;

-- True while an open task or deliverable still belongs to a member whose removal stands.
create function app_private.work_needs_reassignment(p_work_item_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from app_private.member_removal_work f
      join app_private.member_removals r on r.id = f.removal_id
      join public.work_items w on w.id = f.work_item_id
      left join public.tasks t on t.work_item_id = w.id
      left join public.deliverables d on d.work_item_id = w.id
    where f.work_item_id = p_work_item_id and w.archived_at is null and w.owner_member_id = f.owner_member_id
      and not exists (select 1 from app_private.member_restorations y where y.removal_id = r.id)
      and ((w.kind = 'task' and t.workflow_state not in ('done', 'cancelled'))
        or (w.kind = 'deliverable' and d.workflow_state not in ('accepted', 'cancelled'))));
end;
$$;

-- Holds anything that needs a full admin to remove or restore. With p_seats, only those seats count
-- (restore: the positions the removal ended).
create function app_private.member_removal_privileged(p_term uuid, p_membership uuid, p_seats uuid[] default null)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
      select 1 from app_private.tedx_seats s join app_private.tedx_positions p on p.role_id = s.role_id
      where s.term_id = p_term and s.membership_id = p_membership
        and (case when p_seats is null then not s.revoked and s.ends_at > statement_timestamp() else s.id = any(p_seats) end)
        and (p.administrator or p.tier <> 'core'))
    or exists (
      select 1 from public.role_assignments a join public.role_permissions rp on rp.role_id = a.role_id and rp.allowed_scope = a.scope_type
      where a.term_id = p_term and a.term_membership_id = p_membership and a.status = 'active' and a.effective_to > statement_timestamp()
        and rp.capability in ('admin.configure', 'roles.manage'))
    or exists (
      select 1 from public.unit_memberships d
      where d.term_id = p_term and d.term_membership_id = p_membership and d.deployment_type = 'head'
        and d.status = 'active' and d.effective_to > statement_timestamp());
end;
$$;

-- Duties that would break if the person disappeared. Titles of restricted work are not shown.
create function app_private.member_removal_blockers(p_term uuid, p_membership uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce((select jsonb_agg(x.item order by x.item->>'kind', x.item->>'title') from (
    select jsonb_build_object('kind', 'request_contact', 'id', rt.id, 'title', rt.label) item
      from public.request_types rt
      where rt.term_id = p_term and rt.live_enabled and rt.archived_at is null
        and p_membership in (rt.primary_contact_id, rt.backup_contact_id)
    union
    select jsonb_build_object('kind', 'reviewer', 'id', w.id,
        'title', case when w.classification = 'ordinary' and public.can_access_work(w.id, 'summary') then w.title else 'Restricted request' end)
      from public.approval_assignments a join public.workflow_instances wi on wi.id = a.instance_id
        join public.work_items w on w.id = a.request_id
      where a.reviewer_id = p_membership and w.term_id = p_term and w.archived_at is null
        and wi.state in ('paused', 'active', 'needs_revision') and wi.generation = a.generation
  ) x), '[]'::jsonb);
end;
$$;

-- Open tasks and deliverables owned by the member (the work that gets flagged).
create function app_private.member_open_work(p_term uuid, p_member uuid) returns setof public.work_items
language sql stable security definer set search_path = '' as $$
  select w.* from public.work_items w
    left join public.tasks t on t.work_item_id = w.id
    left join public.deliverables d on d.work_item_id = w.id
  where w.term_id = p_term and w.archived_at is null and w.owner_member_id = p_member
    and ((w.kind = 'task' and t.workflow_state not in ('done', 'cancelled'))
      or (w.kind = 'deliverable' and d.workflow_state not in ('accepted', 'cancelled')))
  order by w.id
$$;

-- What removing someone would do, for the confirmation step. `version` is the value remove_member
-- expects. Work titles follow the viewer's own access.
create function public.preview_member_removal(p_term_id uuid, p_membership_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; target public.term_memberships; person public.members; blockers jsonb; privileged boolean;
begin
  actor := app_private.roster_manager(p_term_id, false);
  select * into target from public.term_memberships
    where id = p_membership_id and term_id = p_term_id and membership_kind = 'core';
  if target.id is null then raise exception using errcode = '22023', message = 'member_not_on_roster'; end if;
  select * into person from public.members where id = target.member_id;
  blockers := app_private.member_removal_blockers(p_term_id, target.id);
  privileged := app_private.member_removal_privileged(p_term_id, target.id);
  return jsonb_build_object(
    'membershipId', target.id, 'memberId', person.id, 'name', person.display_name, 'email', person.normalized_email,
    'version', target.version, 'state', target.status,
    'removed', target.status = 'revoked' and (app_private.member_removal_open(target.id)).id is not null,
    'self', target.id = actor.id,
    'needsFullAdmin', privileged,
    'positions', coalesce((select jsonb_agg(jsonb_build_object('roleCode', r.code, 'roleName', r.name, 'committee', u.name, 'tier', p.tier)
        order by case p.tier when 'leadership' then 0 when 'head' then 1 else 2 end, r.name)
      from app_private.tedx_seats s join app_private.tedx_positions p on p.role_id = s.role_id
        join public.roles r on r.id = s.role_id left join public.org_units u on u.id = p.unit_id
      where s.term_id = p_term_id and s.membership_id = target.id and not s.revoked and s.ends_at > statement_timestamp()), '[]'::jsonb),
    'openTasks', (select count(*) from app_private.member_open_work(p_term_id, person.id) ow where ow.kind = 'task'),
    'openDeliverables', (select count(*) from app_private.member_open_work(p_term_id, person.id) ow where ow.kind = 'deliverable'),
    'work', coalesce((select jsonb_agg(jsonb_build_object('id', ow.id, 'kind', ow.kind,
        'title', case when ow.classification = 'ordinary' then ow.title else 'Restricted work' end, 'committee', u.name) order by ow.kind, ow.title, ow.id)
      from (select * from app_private.member_open_work(p_term_id, person.id) limit 100) ow
        left join public.org_units u on u.id = ow.lead_unit_id
      where public.can_access_work(ow.id, 'summary')), '[]'::jsonb),
    'blockers', blockers,
    'canRemove', target.status in ('active', 'pending') and target.id <> actor.id and jsonb_array_length(blockers) = 0
      and (not privileged or app_private.full_admin(p_term_id))
      and exists (select 1 from public.terms t where t.id = p_term_id and t.state = 'active'));
end;
$$;

create function public.remove_member(p_term_id uuid, p_membership_id uuid, p_expected_version integer, p_reason text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor public.term_memberships; target public.term_memberships; prior_status text; payload jsonb; receipt jsonb;
  note text := nullif(btrim(p_reason), ''); actor_name text; removal app_private.member_removals;
  seat app_private.tedx_seats; after_seat app_private.tedx_seats; ended_seats uuid[] := '{}'; ended_deployments uuid[] := '{}';
  w public.work_items; work_unit uuid; event_ref uuid; job_ref uuid; notified integer;
  flagged integer := 0; notified_total integer := 0; unrouted integer := 0;
begin
  perform app_private.readiness_lock(p_term_id);
  actor := app_private.roster_manager(p_term_id, true);
  if p_request_id is null or p_membership_id is null or p_expected_version is null or length(note) > 500 or note ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  payload := jsonb_build_array(p_term_id, p_membership_id, p_expected_version, note);
  receipt := app_private.begin_work_command('remove_member', p_request_id, payload);
  if receipt is not null then return receipt; end if;

  select * into target from public.term_memberships
    where id = p_membership_id and term_id = p_term_id and membership_kind = 'core' for update;
  if target.id is null or target.status not in ('active', 'pending') then
    raise exception using errcode = '22023', message = 'member_not_on_roster';
  end if;
  if target.version is distinct from p_expected_version then raise exception using errcode = '40001', message = 'command_stale_version'; end if;
  if target.id = actor.id then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if app_private.member_removal_privileged(p_term_id, target.id) and not app_private.full_admin(p_term_id) then
    raise exception using errcode = '42501', message = 'role_not_allowed';
  end if;
  if jsonb_array_length(app_private.member_removal_blockers(p_term_id, target.id)) > 0 then
    raise exception using errcode = '55000', message = 'command_dependency_blocked';
  end if;
  select display_name into actor_name from public.members where id = actor.member_id;
  prior_status := target.status;

  -- 1. Access ends now.
  update public.term_memberships set status = 'revoked' where id = target.id returning * into target;

  -- 2. Positions end (same steps as set_member_position clearing a position).
  for seat in select s.* from app_private.tedx_seats s
      where s.term_id = p_term_id and s.membership_id = target.id and not s.revoked and s.ends_at > statement_timestamp()
      order by s.id for update loop
    update public.role_assignments a set status = 'revoked'
      from app_private.tedx_seat_grants g where g.seat_id = seat.id and a.id = g.grant_id and a.status = 'active';
    if seat.deployment_id is not null then
      update public.unit_memberships set status = 'revoked' where id = seat.deployment_id and status = 'active';
    end if;
    update app_private.tedx_seats set revoked = true, version = version + 1 where id = seat.id returning * into after_seat;
    insert into app_private.tedx_seat_history(seat_id, version, actor_id, reason, before_value, after_value)
      values (seat.id, after_seat.version, actor.id, 'Removed from the team', to_jsonb(seat), to_jsonb(after_seat));
    ended_seats := ended_seats || seat.id;
  end loop;

  -- 3. Other committee placements end.
  with ended as (
    update public.unit_memberships d set status = 'revoked'
      where d.term_id = p_term_id and d.term_membership_id = target.id and d.status = 'active' and d.effective_to > statement_timestamp()
      returning d.id)
  select coalesce(array_agg(ended.id order by ended.id), '{}') into ended_deployments from ended;

  insert into app_private.member_removals(term_id, membership_id, previous_status, removed_by, reason, seat_ids, deployment_ids)
    values (p_term_id, target.id, prior_status, actor.id, note, ended_seats, ended_deployments) returning * into removal;

  -- 4. Open work keeps its owner and is flagged; the committee's heads get an in-app notification.
  for w in select * from app_private.member_open_work(p_term_id, target.member_id) loop
    work_unit := null;
    if w.kind = 'task' then
      select coalesce(t.assigned_unit_id, w.lead_unit_id) into work_unit from public.tasks t where t.work_item_id = w.id;
    else
      work_unit := w.lead_unit_id;
    end if;
    insert into public.audit_events(organization_id, term_id, actor_id, actor_display_name, action, work_item_id, revision, request_id, redacted_diff)
      values (w.organization_id, w.term_id, auth.uid(), actor_name, 'flag_for_reassignment', w.id, w.version,
        md5(p_request_id::text || ':' || w.id::text)::uuid, jsonb_build_object('fields', jsonb_build_array('owner_removed')))
      returning id into event_ref;
    -- Delivered here directly: the generic dispatcher routes task events to the owner, who has left.
    insert into public.outbox_jobs(event_id, work_item_id, event_type, payload, state, delivered_at)
      values (event_ref, w.id, 'flag_for_reassignment', jsonb_build_object('eventId', event_ref, 'workItemId', w.id, 'version', w.version),
        'delivered', statement_timestamp())
      returning id into job_ref;
    insert into public.notifications(job_id, recipient_id, target_kind, target_id)
      select distinct job_ref, d.term_membership_id, w.kind, w.id
      from public.unit_memberships d join public.org_units u on u.id = d.unit_id and u.archived_at is null
        join public.term_memberships tm on tm.id = d.term_membership_id
      where work_unit is not null and d.unit_id = work_unit and d.term_id = p_term_id and d.deployment_type = 'head' and d.status = 'active'
        and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
        and tm.status = 'active' and tm.membership_kind = 'core' and tm.id <> target.id
      on conflict (job_id, recipient_id) do nothing;
    get diagnostics notified = row_count;
    insert into app_private.member_removal_work(removal_id, work_item_id, owner_member_id, heads_notified)
      values (removal.id, w.id, target.member_id, notified);
    flagged := flagged + 1;
    notified_total := notified_total + notified;
    if notified = 0 then unrouted := unrouted + 1; end if;
  end loop;

  return app_private.notification_receipt(p_term_id, 'remove_member', p_request_id, payload, jsonb_build_object(
    'removalId', removal.id, 'membershipId', target.id, 'version', target.version, 'endedPositions', cardinality(ended_seats),
    'endedPlacements', cardinality(ended_deployments), 'flaggedWork', flagged, 'headsNotified', notified_total,
    'workWithoutHead', unrouted));
end;
$$;

create function public.restore_member(p_term_id uuid, p_membership_id uuid, p_expected_version integer, p_reason text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor public.term_memberships; target public.term_memberships; payload jsonb; receipt jsonb; note text := nullif(btrim(p_reason), '');
  removal app_private.member_removals; sid uuid; seat app_private.tedx_seats; before_seat jsonb; position app_private.tedx_positions;
  revived uuid[] := '{}'; skipped uuid[] := '{}'; starts timestamptz; placements integer;
begin
  perform app_private.readiness_lock(p_term_id);
  actor := app_private.roster_manager(p_term_id, true);
  if p_request_id is null or p_membership_id is null or p_expected_version is null or length(note) > 500 or note ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  payload := jsonb_build_array(p_term_id, p_membership_id, p_expected_version, note);
  receipt := app_private.begin_work_command('restore_member', p_request_id, payload);
  if receipt is not null then return receipt; end if;

  select * into target from public.term_memberships
    where id = p_membership_id and term_id = p_term_id and membership_kind = 'core' for update;
  if target.id is null then raise exception using errcode = '22023', message = 'member_not_on_roster'; end if;
  if target.version is distinct from p_expected_version then raise exception using errcode = '40001', message = 'command_stale_version'; end if;
  removal := app_private.member_removal_open(target.id);
  if removal.id is null or target.status <> 'revoked' then raise exception using errcode = '22023', message = 'member_not_removed'; end if;
  if target.ends_at <= statement_timestamp()
      or not exists (select 1 from public.members m where m.id = target.member_id and m.account_state in ('active', 'invited')) then
    raise exception using errcode = '55000', message = 'command_dependency_blocked';
  end if;
  if app_private.member_removal_privileged(p_term_id, target.id, removal.seat_ids) and not app_private.full_admin(p_term_id) then
    raise exception using errcode = '42501', message = 'role_not_allowed';
  end if;

  update public.term_memberships set status = removal.previous_status where id = target.id returning * into target;

  -- Revive the positions ended by the removal, unless the position is gone or held by them again.
  starts := greatest(statement_timestamp(), target.joined_at);
  foreach sid in array removal.seat_ids loop
    -- SELECT INTO without a row leaves the variable all null, so a missing seat or position is skipped.
    select * into seat from app_private.tedx_seats where id = sid for update;
    select p.* into position from app_private.tedx_positions p join public.roles r on r.id = p.role_id and r.state = 'active'
      left join public.org_units u on u.id = p.unit_id
      where p.role_id = seat.role_id and p.term_id = p_term_id and (p.unit_id is null or u.archived_at is null);
    if seat.id is null or not seat.revoked or position.role_id is null or exists (
        select 1 from app_private.tedx_seats s where s.term_id = p_term_id and s.membership_id = target.id and s.role_id = seat.role_id
          and not s.revoked and s.ends_at > statement_timestamp()) then
      skipped := skipped || sid;
      continue;
    end if;
    before_seat := to_jsonb(seat);
    update app_private.tedx_seats set revoked = false, deployment_id = null, starts_at = starts, ends_at = target.ends_at,
      version = version + 1 where id = seat.id returning * into seat;
    seat := app_private.tedx_materialize_seat(seat, position, actor);
    insert into app_private.tedx_seat_history(seat_id, version, actor_id, reason, before_value, after_value)
      values (seat.id, seat.version, actor.id, 'Restored to the team', before_seat, to_jsonb(seat));
    revived := revived || sid;
  end loop;

  update public.unit_memberships d set status = 'active', approved_by = actor.id
    from public.org_units u
    where d.id = any(removal.deployment_ids) and u.id = d.unit_id and u.archived_at is null
      and d.status = 'revoked' and d.effective_to > statement_timestamp();
  get diagnostics placements = row_count;

  insert into app_private.member_restorations(removal_id, restored_by, reason, restored_seat_ids, skipped_seat_ids)
    values (removal.id, actor.id, note, revived, skipped);

  return app_private.notification_receipt(p_term_id, 'restore_member', p_request_id, payload, jsonb_build_object(
    'removalId', removal.id, 'membershipId', target.id, 'version', target.version, 'restoredPositions', cardinality(revived),
    'skippedPositions', cardinality(skipped), 'restoredPlacements', placements));
end;
$$;

-- Removed members of the term (not yet restored), newest first, plus recent removal history.
create function public.read_removed_members(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare term_open boolean; full_admin boolean;
begin
  perform app_private.roster_manager(p_term_id, false);
  term_open := exists (select 1 from public.terms t where t.id = p_term_id and t.state = 'active');
  full_admin := app_private.full_admin(p_term_id);
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'removalId', r.id, 'membershipId', tm.id, 'memberId', m.id, 'name', m.display_name, 'email', m.normalized_email,
        'version', tm.version, 'removedAt', r.removed_at, 'removedByName', rb.display_name, 'reason', r.reason,
        'positions', coalesce((select jsonb_agg(ro.name order by ro.name) from app_private.tedx_seats s join public.roles ro on ro.id = s.role_id
          where s.id = any(r.seat_ids)), '[]'::jsonb),
        'work', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind,
            'title', case when w.classification = 'ordinary' then w.title else 'Restricted work' end,
            'committee', u.name, 'headsNotified', f.heads_notified) order by w.kind, w.title, w.id)
          from app_private.member_removal_work f join public.work_items w on w.id = f.work_item_id
            left join public.org_units u on u.id = w.lead_unit_id
          where f.removal_id = r.id and app_private.work_needs_reassignment(w.id) and public.can_access_work(w.id, 'summary')), '[]'::jsonb),
        'canRestore', term_open and tm.ends_at > statement_timestamp() and m.account_state in ('active', 'invited')
          and (full_admin or not app_private.member_removal_privileged(p_term_id, tm.id, r.seat_ids)))
        order by r.removed_at desc, r.id)
      from app_private.member_removals r join public.term_memberships tm on tm.id = r.membership_id
        join public.members m on m.id = tm.member_id
        left join public.term_memberships rbm on rbm.id = r.removed_by left join public.members rb on rb.id = rbm.member_id
      where r.term_id = p_term_id and tm.status = 'revoked'
        and not exists (select 1 from app_private.member_restorations y where y.removal_id = r.id)), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(h.item order by h.happened_at desc) from (
        select e.happened_at, e.item from (
          select r.removed_at as happened_at, jsonb_build_object('kind', 'removed', 'at', r.removed_at, 'membershipId', r.membership_id,
              'name', m.display_name, 'byName', b.display_name, 'reason', r.reason) as item
            from app_private.member_removals r join public.term_memberships tm on tm.id = r.membership_id
              join public.members m on m.id = tm.member_id
              join public.term_memberships bm on bm.id = r.removed_by join public.members b on b.id = bm.member_id
            where r.term_id = p_term_id
          union all
          select y.restored_at as happened_at, jsonb_build_object('kind', 'restored', 'at', y.restored_at, 'membershipId', r.membership_id,
              'name', m.display_name, 'byName', b.display_name, 'reason', y.reason) as item
            from app_private.member_restorations y join app_private.member_removals r on r.id = y.removal_id
              join public.term_memberships tm on tm.id = r.membership_id join public.members m on m.id = tm.member_id
              join public.term_memberships bm on bm.id = y.restored_by join public.members b on b.id = bm.member_id
            where r.term_id = p_term_id) e
        order by e.happened_at desc limit 50) h), '[]'::jsonb),
    'canRestore', term_open);
end;
$$;

revoke all on function app_private.member_removal_open(uuid), app_private.work_needs_reassignment(uuid),
  app_private.member_removal_privileged(uuid, uuid, uuid[]), app_private.member_removal_blockers(uuid, uuid),
  app_private.member_open_work(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.preview_member_removal(uuid, uuid), public.remove_member(uuid, uuid, integer, text, uuid),
  public.restore_member(uuid, uuid, integer, text, uuid), public.read_removed_members(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.preview_member_removal(uuid, uuid), public.remove_member(uuid, uuid, integer, text, uuid),
  public.restore_member(uuid, uuid, integer, text, uuid), public.read_removed_members(uuid) to authenticated;

commit;

-- Committee setup checklist for heads (owner request, 2026-12-01): "once they open the tool for
-- the first time, create a todo list for them to set up whatever hasn't been set up yet for their
-- committee (since some committees can have multiple heads). so it'll be a task that'll either be
-- solo or collective."
--
-- What "set up" means here. Only things the data can check, computed live on every read, so the
-- list is always truthful:
--   members       At least one member (not a head) is placed in the committee. PMs place people;
--                 heads check the list and ask a PM if someone is missing.
--   links         The committee page has at least one quick link (app_private.committee_links).
--   meeting       A confirmed calendar event belongs to the committee (calendar_events, lead unit).
--   deliverable   Delivery committees only: the committee leads a deliverable that is not cancelled.
--   member_tasks  Every member who can hold a task (signed in) has one for this committee that is
--                 not cancelled or archived (as assignee or collaborator).
-- Each item reports when it became true and who did it (the creator of the earliest record that
-- satisfies it; for member_tasks the creator of the latest qualifying task; for members the person
-- who placed the first member).
--
-- Tasks. ensure_committee_setup_tasks creates one real task (public.tasks through the normal
-- app_private.task_command create path) per item that is not done yet, once per committee and item:
-- with one head it is a solo task assigned to that head; with several heads it is a shared task
-- assigned to the first head (by name) with every other head as a collaborator (the existing
-- task_collaborators concept), so any head can work on and close it. app_private.committee_setup_tasks
-- links item to task and is unique per (term, committee, item), so re-opening, a second head opening,
-- or two heads opening at once (advisory lock per committee) never duplicates a task. Every read and
-- ensure call closes linked tasks whose item is now done, through the normal transition path, as the
-- calling head (task revisions record who). If that close is refused (for example the task is marked
-- stuck), it is retried on the next read.
--
-- Access: heads of the committee (committee.manage scoped to it) and full admins (admin.configure and
-- roles.manage, the PM preset). Everything else is denied (42501). New table in app_private with RLS
-- forced and every privilege revoked; registered in the disposition catalog.
begin;

create table app_private.committee_setup_tasks (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  unit_id uuid not null references public.org_units(id),
  item_key text not null check (item_key in ('members', 'links', 'meeting', 'deliverable', 'member_tasks')),
  work_item_id uuid not null references public.work_items(id),
  shared boolean not null,
  created_at timestamptz not null default statement_timestamp(),
  created_by uuid not null references public.term_memberships(id),
  closed_at timestamptz,
  unique (term_id, unit_id, item_key)
);
create index committee_setup_tasks_unit on app_private.committee_setup_tasks(unit_id);
create index committee_setup_tasks_work on app_private.committee_setup_tasks(work_item_id);
create index committee_setup_tasks_created_by on app_private.committee_setup_tasks(created_by);
alter table app_private.committee_setup_tasks enable row level security;
alter table app_private.committee_setup_tasks force row level security;
revoke all on app_private.committee_setup_tasks from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.committee_setup_tasks
  for each row execute function app_private.turnover_frozen_guard();

-- Heads of the committee (scoped committee.manage) and full admins, for a live committee.
create function app_private.committee_setup_manager(p_term uuid, p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.org_units u where u.id = p_unit and u.term_id = p_term and u.archived_at is null)
    and (coalesce(public.has_capability(p_term, 'committee.manage', p_unit), false) or app_private.full_admin(p_term))
$$;

-- The committee's heads who can hold a task: active head deployment, signed-in active account.
create function app_private.committee_setup_heads(p_term uuid, p_unit uuid)
returns table(membership_id uuid, member_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select distinct on (m.id) tm.id, m.id, m.display_name
  from public.unit_memberships d
    join public.term_memberships tm on tm.id = d.term_membership_id and tm.status = 'active'
      and tm.joined_at <= statement_timestamp() and tm.ends_at > statement_timestamp()
    join public.members m on m.id = tm.member_id and m.account_state = 'active' and m.auth_user_id is not null
  where d.term_id = p_term and d.unit_id = p_unit and d.deployment_type = 'head' and d.status = 'active'
    and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
  order by m.id
$$;

-- People placed in the committee who are not its heads. ready: can hold a task now.
create function app_private.committee_setup_members(p_term uuid, p_unit uuid)
returns table(membership_id uuid, member_id uuid, ready boolean, since timestamptz, placed_by uuid)
language sql stable security definer set search_path = '' as $$
  select tm.id, m.id, m.account_state = 'active' and m.auth_user_id is not null,
    min(d.effective_from), (array_agg(d.approved_by order by d.effective_from, d.id))[1]
  from public.unit_memberships d
    join public.term_memberships tm on tm.id = d.term_membership_id and tm.status = 'active' and tm.ends_at > statement_timestamp()
    join public.members m on m.id = tm.member_id and m.account_state in ('active', 'invited')
  where d.term_id = p_term and d.unit_id = p_unit and d.status = 'active'
    and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
    and not exists(select 1 from public.unit_memberships h where h.term_membership_id = tm.id and h.unit_id = p_unit
      and h.deployment_type = 'head' and h.status = 'active'
      and h.effective_from <= statement_timestamp() and h.effective_to > statement_timestamp())
  group by tm.id, m.id, m.account_state, m.auth_user_id
$$;

create function app_private.committee_setup_membership_name(p_membership uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.display_name from public.term_memberships tm join public.members m on m.id = tm.member_id where tm.id = p_membership
$$;

create function app_private.committee_setup_user_name(p_org uuid, p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.display_name from public.members m where m.organization_id = p_org and m.auth_user_id = p_user order by m.id limit 1
$$;

-- Task wording for each item (the checklist wording itself lives in the client).
create function app_private.committee_setup_copy(p_key text, p_unit_name text)
returns table(title text, body text)
language sql immutable set search_path = '' as $$
  select x.title, x.body || E'\n\nThis is part of your committee setup checklist on Today. It closes by itself once the workspace shows it is done.'
  from (values
    ('members', 'Check the ' || p_unit_name || ' member list',
      'Open your committee page and make sure everyone in ' || p_unit_name || ' is listed. A PM adds people, so message one if someone is missing.'),
    ('links', 'Add quick links for ' || p_unit_name,
      'Add the links your committee opens all the time (the shared Drive folder, sheets, forms) to the committee page, so members find them in one tap.'),
    ('meeting', 'Put the first ' || p_unit_name || ' meeting on the calendar',
      'Add your first committee meeting to the calendar so members see it on Today and get a reminder.'),
    ('deliverable', 'Plan the first ' || p_unit_name || ' deliverable',
      'Create the first deliverable your committee owns, with a due date, so it shows on the timeline.'),
    ('member_tasks', 'Give each ' || p_unit_name || ' member a first task',
      'Create at least one task for every member of your committee, so everyone knows what to start on.')
  ) as x(key, title, body)
  where x.key = p_key
$$;

-- Live state of every item, in display order. Each element:
-- {key, applies, done, doneAt, doneBy, count, total}. count/total are filled where a count helps
-- (members placed; members with a task out of members who can hold one).
create function app_private.committee_setup_state(p_term uuid, p_unit uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  u public.org_units; items jsonb := '[]'::jsonb;
  n integer; ready integer; covered integer; at_time timestamptz; by_name text; by_member uuid; by_user uuid;
begin
  select * into u from public.org_units where id = p_unit and term_id = p_term and archived_at is null;
  if u.id is null then return null; end if;

  -- members
  select count(*)::integer, min(s.since) into n, at_time from app_private.committee_setup_members(p_term, p_unit) s;
  select s.placed_by into by_member from app_private.committee_setup_members(p_term, p_unit) s order by s.since, s.membership_id limit 1;
  items := items || jsonb_build_object('key', 'members', 'applies', true, 'done', n > 0,
    'doneAt', case when n > 0 then at_time end,
    'doneBy', case when n > 0 then app_private.committee_setup_membership_name(by_member) end, 'count', n, 'total', null);

  -- links
  select count(*)::integer into n from app_private.committee_links l
    where l.term_id = p_term and l.unit_id = p_unit and l.archived_at is null;
  select l.created_at, app_private.committee_setup_membership_name(l.created_by) into at_time, by_name
    from app_private.committee_links l where l.term_id = p_term and l.unit_id = p_unit and l.archived_at is null
    order by l.created_at, l.id limit 1;
  items := items || jsonb_build_object('key', 'links', 'applies', true, 'done', n > 0,
    'doneAt', case when n > 0 then at_time end, 'doneBy', case when n > 0 then by_name end, 'count', n, 'total', null);

  -- meeting
  at_time := null; by_user := null;
  select w.created_at, w.created_by into at_time, by_user
    from public.calendar_events e join public.work_items w on w.id = e.work_item_id
    where w.term_id = p_term and w.lead_unit_id = p_unit and w.archived_at is null and e.state = 'confirmed'
    order by w.created_at, w.id limit 1;
  items := items || jsonb_build_object('key', 'meeting', 'applies', true, 'done', at_time is not null,
    'doneAt', at_time, 'doneBy', app_private.committee_setup_user_name(u.organization_id, by_user), 'count', null, 'total', null);

  -- deliverable (delivery committees only)
  at_time := null; by_user := null;
  if u.delivery_committee then
    select w.created_at, w.created_by into at_time, by_user
      from public.work_items w join public.deliverables d on d.work_item_id = w.id
      where w.term_id = p_term and w.kind = 'deliverable' and w.lead_unit_id = p_unit and w.archived_at is null
        and d.workflow_state <> 'cancelled'
      order by w.created_at, w.id limit 1;
  end if;
  items := items || jsonb_build_object('key', 'deliverable', 'applies', u.delivery_committee, 'done', at_time is not null,
    'doneAt', at_time, 'doneBy', app_private.committee_setup_user_name(u.organization_id, by_user), 'count', null, 'total', null);

  -- member_tasks
  at_time := null; by_user := null;
  select count(*)::integer into ready from app_private.committee_setup_members(p_term, p_unit) s where s.ready;
  with qualifying as (
    select distinct on (p.member_id) p.member_id, w.created_at, w.created_by
    from app_private.committee_setup_members(p_term, p_unit) p
      join public.tasks t on t.term_id = p_term and t.workflow_state <> 'cancelled'
        and (t.assignee_id = p.member_id or exists(select 1 from public.task_collaborators c
          where c.work_item_id = t.work_item_id and c.member_id = p.member_id))
      join public.work_items w on w.id = t.work_item_id and w.archived_at is null
    where p.ready and coalesce(t.assigned_unit_id, w.lead_unit_id) = p_unit
    order by p.member_id, w.created_at, w.id
  )
  select count(q.member_id)::integer, max(q.created_at), (array_agg(q.created_by order by q.created_at desc))[1]
    into covered, at_time, by_user
    from qualifying q;
  items := items || jsonb_build_object('key', 'member_tasks', 'applies', true, 'done', ready > 0 and covered >= ready,
    'doneAt', case when ready > 0 and covered >= ready then at_time end,
    'doneBy', case when ready > 0 and covered >= ready then app_private.committee_setup_user_name(u.organization_id, by_user) end,
    'count', covered, 'total', ready);

  return items;
end;
$$;

-- Closes linked tasks whose item is now done, as the caller, through the normal transition path.
-- Tasks finished or cancelled by hand just stop being tracked.
create function app_private.committee_setup_sync(p_term uuid, p_unit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; state jsonb;
begin
  if not exists(select 1 from app_private.committee_setup_tasks s where s.term_id = p_term and s.unit_id = p_unit and s.closed_at is null) then
    return;
  end if;
  state := app_private.committee_setup_state(p_term, p_unit);
  for r in
    select s.id, s.item_key, s.work_item_id, w.version, w.archived_at, t.workflow_state
    from app_private.committee_setup_tasks s
      join public.work_items w on w.id = s.work_item_id
      join public.tasks t on t.work_item_id = s.work_item_id
    where s.term_id = p_term and s.unit_id = p_unit and s.closed_at is null
    order by s.item_key
  loop
    if r.archived_at is not null or r.workflow_state in ('done', 'cancelled') then
      update app_private.committee_setup_tasks set closed_at = statement_timestamp() where id = r.id;
      continue;
    end if;
    if coalesce((select (i.value->>'done')::boolean from jsonb_array_elements(state) i where i.value->>'key' = r.item_key), false) then
      begin
        perform app_private.task_command('transition_task', p_term, r.work_item_id,
          jsonb_build_object('state', 'done', 'reason', 'Committee setup: the workspace shows this is done.',
            'evidence', 'Checked automatically by the committee setup checklist.'),
          r.version, md5('committee_setup_close:' || r.work_item_id::text)::uuid);
        update app_private.committee_setup_tasks set closed_at = statement_timestamp() where id = r.id;
      exception when others then
        -- Refused for this caller or state (for example marked stuck): the next read tries again.
        null;
      end;
    end if;
  end loop;
end;
$$;

-- One committee's checklist. mode: solo (one head) or shared (several heads; heads listed).
create function app_private.committee_setup_json(p_term uuid, p_unit uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with state as (select app_private.committee_setup_state(p_term, p_unit) items),
  heads as (select h.member_id, h.display_name from app_private.committee_setup_heads(p_term, p_unit) h),
  rows as (
    select i.value || jsonb_build_object('taskId', s.work_item_id, 'taskState', t.workflow_state) item, i.ordinality n,
      (i.value->>'applies')::boolean applies, (i.value->>'done')::boolean done
    from state cross join lateral jsonb_array_elements(state.items) with ordinality i
      left join app_private.committee_setup_tasks s on s.term_id = p_term and s.unit_id = p_unit and s.item_key = i.value->>'key'
      left join public.tasks t on t.work_item_id = s.work_item_id
  )
  select jsonb_build_object('unitId', u.id, 'code', u.code, 'name', u.name, 'delivery', u.delivery_committee,
    'mode', case when (select count(*) from heads) > 1 then 'shared' else 'solo' end,
    'heads', coalesce((select jsonb_agg(jsonb_build_object('id', h.member_id, 'name', h.display_name) order by h.display_name, h.member_id) from heads h), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(r.item - 'applies' order by r.n) from rows r where r.applies), '[]'::jsonb),
    'done', (select count(*) from rows r where r.applies and r.done),
    'total', (select count(*) from rows r where r.applies))
  from public.org_units u where u.id = p_unit and u.term_id = p_term and u.archived_at is null
$$;

-- The committees a caller heads (active head deployment), else every live committee for a full admin.
create function app_private.committee_setup_scope(p_term uuid, p_membership uuid)
returns table(unit_id uuid, scope text)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select distinct u.id from public.org_units u join public.unit_memberships d on d.unit_id = u.id
    where u.term_id = p_term and u.archived_at is null and d.term_membership_id = p_membership
      and d.deployment_type = 'head' and d.status = 'active'
      and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
      and app_private.committee_setup_manager(p_term, u.id)
  )
  select m.id, 'head' from mine m
  union all
  select u.id, 'all' from public.org_units u
  where not exists(select 1 from mine) and app_private.full_admin(p_term) and u.term_id = p_term and u.archived_at is null
$$;

create function app_private.committee_setup_list(p_term uuid, p_membership uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'scope', coalesce((select min(s.scope) from app_private.committee_setup_scope(p_term, p_membership) s), 'none'),
    'units', coalesce((select jsonb_agg(app_private.committee_setup_json(p_term, s.unit_id) order by u.name, u.id)
      from app_private.committee_setup_scope(p_term, p_membership) s join public.org_units u on u.id = s.unit_id), '[]'::jsonb),
    'refreshedAt', statement_timestamp())
$$;

-- The caller's committees ({scope: head | all | none, units: [...]}). Closes tasks that are now done.
create function public.read_my_committee_setup(p_term_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; r record;
begin
  actor := app_private.request_actor(p_term_id, false);
  for r in select s.unit_id from app_private.committee_setup_scope(p_term_id, actor.id) s loop
    perform app_private.committee_setup_sync(p_term_id, r.unit_id);
  end loop;
  return app_private.committee_setup_list(p_term_id, actor.id);
end;
$$;

-- One committee's checklist, for its heads and full admins. Closes tasks that are now done.
create function public.read_committee_setup(p_term_id uuid, p_unit_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.request_actor(p_term_id, false);
  if not app_private.committee_setup_manager(p_term_id, p_unit_id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  perform app_private.committee_setup_sync(p_term_id, p_unit_id);
  return app_private.committee_setup_json(p_term_id, p_unit_id);
end;
$$;

-- Creates the setup tasks that are missing, then returns the same shape as read_my_committee_setup
-- plus {created, skipped}. Idempotent.
-- p_unit_id null: every committee the caller heads (a full admin who heads none gets no tasks).
-- p_unit_id set: that committee, for its heads and full admins.
-- skipped counts items whose task could not be created (for example a committee with no signed-in
-- head yet); they are tried again on the next call.
create function public.ensure_committee_setup_tasks(p_term_id uuid, p_unit_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor public.term_memberships; unit public.org_units; state jsonb; item jsonb; heads uuid[]; wording record;
  lead uuid; data jsonb; receipt jsonb; created integer := 0; skipped integer := 0;
  due date := (statement_timestamp() at time zone 'Asia/Manila')::date + 7;
begin
  actor := app_private.request_actor(p_term_id, true);
  if app_private.disposition_replay_required(p_term_id)
    or (p_unit_id is not null and not app_private.committee_setup_manager(p_term_id, p_unit_id)) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;

  for unit in
    select u.* from public.org_units u
    where u.term_id = p_term_id and u.archived_at is null
      and (u.id = p_unit_id or (p_unit_id is null and exists(select 1 from app_private.committee_setup_scope(p_term_id, actor.id) s
        where s.unit_id = u.id and s.scope = 'head')))
    order by u.name, u.id
  loop
    -- Two heads opening at once wait for each other here, then see each other's rows.
    perform pg_advisory_xact_lock(hashtextextended('committee_setup:' || unit.id::text, 0));
    perform app_private.committee_setup_sync(p_term_id, unit.id);
    select array_agg(h.member_id order by h.display_name, h.member_id) into heads
      from app_private.committee_setup_heads(p_term_id, unit.id) h;
    -- Heads who joined after the setup tasks were made: add each current head who is missing from an
    -- open setup task as a collaborator, so the task is shared with every head. Idempotent (the
    -- primary key absorbs repeats); a task that gains a second head becomes shared.
    with open_tasks as (
      select s.id, s.work_item_id, t.organization_id, t.assignee_id
      from app_private.committee_setup_tasks s
        join public.tasks t on t.work_item_id = s.work_item_id and t.workflow_state not in ('done', 'cancelled')
        join public.work_items w on w.id = s.work_item_id and w.archived_at is null
      where s.term_id = p_term_id and s.unit_id = unit.id and s.closed_at is null
    ), added as (
      insert into public.task_collaborators(organization_id, term_id, work_item_id, member_id)
      select o.organization_id, p_term_id, o.work_item_id, h.member_id
      from open_tasks o cross join app_private.committee_setup_heads(p_term_id, unit.id) h
      where h.member_id is distinct from o.assignee_id
      on conflict do nothing
      returning work_item_id
    )
    update app_private.committee_setup_tasks s set shared = true
      where s.work_item_id in (select a.work_item_id from added a) and not s.shared;
    state := app_private.committee_setup_state(p_term_id, unit.id);
    -- The caller leads the task when deployed in the committee (or a full admin); otherwise the task
    -- is only assigned to the committee, which its heads may do without a deployment.
    lead := case when app_private.full_admin(p_term_id) or exists(select 1 from public.unit_memberships d
      where d.term_membership_id = actor.id and d.unit_id = unit.id and d.status = 'active'
        and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()) then unit.id end;

    for item in select i.value from jsonb_array_elements(state) i
      where (i.value->>'applies')::boolean and not (i.value->>'done')::boolean
        and not exists(select 1 from app_private.committee_setup_tasks s
          where s.term_id = p_term_id and s.unit_id = unit.id and s.item_key = i.value->>'key')
    loop
      if heads is null or cardinality(heads) = 0 then skipped := skipped + 1; continue; end if;
      select * into wording from app_private.committee_setup_copy(item->>'key', unit.name);
      data := jsonb_build_object('title', wording.title, 'summary', 'Committee setup for ' || unit.name, 'body', wording.body,
        'leadUnitId', lead, 'assignedUnitId', unit.id, 'assigneeId', heads[1]::text,
        'collaborators', to_jsonb(coalesce(heads[2:], '{}'::uuid[])::text[]),
        'checklist', '[]'::jsonb, 'taskType', 'ordinary', 'classification', 'ordinary', 'dueOn', due::text);
      begin
        receipt := app_private.task_command('create_task', p_term_id, null, data, null,
          md5('committee_setup:' || p_term_id::text || ':' || unit.id::text || ':' || (item->>'key'))::uuid);
        insert into app_private.committee_setup_tasks(term_id, unit_id, item_key, work_item_id, shared, created_by)
          values (p_term_id, unit.id, item->>'key', (receipt->>'workItemId')::uuid, cardinality(heads) > 1, actor.id);
        created := created + 1;
      exception when others then
        skipped := skipped + 1;
      end;
    end loop;
  end loop;

  return app_private.committee_setup_list(p_term_id, actor.id) || jsonb_build_object('created', created, 'skipped', skipped);
end;
$$;

revoke all on function app_private.committee_setup_manager(uuid, uuid), app_private.committee_setup_heads(uuid, uuid),
  app_private.committee_setup_members(uuid, uuid), app_private.committee_setup_membership_name(uuid),
  app_private.committee_setup_user_name(uuid, uuid), app_private.committee_setup_copy(text, text),
  app_private.committee_setup_state(uuid, uuid), app_private.committee_setup_sync(uuid, uuid),
  app_private.committee_setup_json(uuid, uuid), app_private.committee_setup_scope(uuid, uuid),
  app_private.committee_setup_list(uuid, uuid),
  public.read_my_committee_setup(uuid), public.read_committee_setup(uuid, uuid), public.ensure_committee_setup_tasks(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.read_my_committee_setup(uuid), public.read_committee_setup(uuid, uuid),
  public.ensure_committee_setup_tasks(uuid, uuid) to authenticated;

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
values ('app_private.committee_setup_tasks', 'operational', 'term', array['id'],
  'select app_private.disposition_key(''app_private.committee_setup_tasks'',array[x.id::text]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',x.id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.committee_setup_tasks x where x.term_id=$1',
  app_private.disposition_structure('app_private.committee_setup_tasks'), false);

do $$
begin
  if not app_private.disposition_catalog_current() then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed',
      detail = 'A public or app_private table is still missing from app_private.disposition_sources.';
  end if;
end $$;

commit;

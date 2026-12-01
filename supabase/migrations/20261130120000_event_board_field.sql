-- Event board membership as an explicit field (owner decision D2).
--
-- Before: read_event_board listed tasks and deliverables whose title contained "contest" or
-- "TEDify" (20261127310000_event_boards.sql). Now each task or deliverable carries a set of board
-- keys, stored beside the item in app_private.work_item_boards (work_items itself is unchanged).
-- Keys match BoardId in src/features/event-boards/api.ts: 'contest' (Online contest) and 'tedify'.
--
--   set_work_item_boards(work item, boards[], expected version, request id): anyone who can edit the
--     item. Optimistic lock on the board row's version (0 before the first save). Each change is
--     kept in app_private.work_item_board_history.
--   read_work_item_boards(work item): the item's boards, version and whether the caller can edit.
--   read_event_board: same signature and keys; items are now picked by board key.
--
-- One-time backfill: items whose title contains the old keyword get that board key, so boards look
-- the same on the day this ships. Frozen and archived terms are left alone.
begin;

create table app_private.work_item_boards (
  work_item_id uuid primary key references public.work_items(id),
  term_id uuid not null references public.terms(id),
  boards text[] not null default '{}' check (boards <@ array['contest','tedify']::text[] and cardinality(boards) <= 10),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default statement_timestamp(),
  updated_by uuid references public.term_memberships(id)
);
create index work_item_boards_boards_idx on app_private.work_item_boards using gin (boards);
create index work_item_boards_term_id_idx on app_private.work_item_boards(term_id);
create index work_item_boards_updated_by on app_private.work_item_boards(updated_by);

create table app_private.work_item_board_history (
  work_item_id uuid not null references public.work_items(id),
  version integer not null check (version > 0),
  term_id uuid not null references public.terms(id),
  boards_before text[] not null,
  boards_after text[] not null,
  changed_by uuid references public.term_memberships(id),
  changed_at timestamptz not null default statement_timestamp(),
  primary key (work_item_id, version)
);
create index work_item_board_history_changed_by on app_private.work_item_board_history(changed_by);
create index work_item_board_history_term_idx on app_private.work_item_board_history(term_id);

do $$
declare relation text;
begin
  foreach relation in array array['work_item_boards','work_item_board_history'] loop
    execute format('alter table app_private.%I enable row level security', relation);
    execute format('alter table app_private.%I force row level security', relation);
    execute format('revoke all on app_private.%I from public,anon,authenticated,service_role', relation);
    execute format('create trigger turnover_freeze_guard before insert or update or delete on app_private.%I for each row execute function app_private.turnover_frozen_guard()', relation);
  end loop;
end $$;
create trigger immutable_work_item_board_history before update or delete on app_private.work_item_board_history
  for each row execute function app_private.request_history_guard();

insert into app_private.disposition_sources(source_key,category,scope_kind,key_columns,query_sql,structure_hash,preserve)
select 'app_private.'||source,'operational','term',key_columns,
  format('select app_private.disposition_key(%L,array[%s]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',null::uuid,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.%I x where x.term_id=$1',
    'app_private.'||source,
    (select string_agg(format('x.%I::text',k),',' order by o) from unnest(key_columns) with ordinality u(k,o)),
    source),
  app_private.disposition_structure('app_private.'||source),false
from (values
  ('work_item_boards',array['work_item_id']),
  ('work_item_board_history',array['work_item_id','version'])
) definitions(source,key_columns)
on conflict(source_key) do update set category=excluded.category,scope_kind=excluded.scope_kind,key_columns=excluded.key_columns,
  query_sql=excluded.query_sql,structure_hash=excluded.structure_hash,preserve=excluded.preserve;

-- Known board keys, in display order. Keep in step with the check constraint above and BoardId.
create function app_private.event_board_keys() returns text[]
language sql immutable set search_path = '' as $$ select array['contest','tedify']::text[] $$;

-- One-time backfill from the old title convention (same match as before: case-insensitive substring).
insert into app_private.work_item_boards(work_item_id, term_id, boards, updated_by)
select w.id, w.term_id,
  array_remove(array[case when strpos(lower(w.title), 'contest') > 0 then 'contest' end,
    case when strpos(lower(w.title), 'tedify') > 0 then 'tedify' end], null),
  null
from public.work_items w join public.terms t on t.id = w.term_id
where w.kind in ('task', 'deliverable') and w.archived_at is null and t.state not in ('frozen', 'archived')
  and (strpos(lower(w.title), 'contest') > 0 or strpos(lower(w.title), 'tedify') > 0)
on conflict (work_item_id) do nothing;

insert into app_private.work_item_board_history(work_item_id, version, term_id, boards_before, boards_after, changed_by, changed_at)
select b.work_item_id, b.version, b.term_id, '{}', b.boards, null, b.updated_at
from app_private.work_item_boards b
on conflict do nothing;

create function public.read_work_item_boards(p_work_item_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w public.work_items; b app_private.work_item_boards;
begin
  select * into w from public.work_items where id = p_work_item_id and kind in ('task', 'deliverable');
  if w.id is null or not public.can_access_work(w.id, 'summary') then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  perform app_private.request_actor(w.term_id, false);
  select * into b from app_private.work_item_boards where work_item_id = w.id;
  return jsonb_build_object('workItemId', w.id, 'boards', to_jsonb(coalesce(b.boards, '{}'::text[])), 'version', coalesce(b.version, 0),
    'available', to_jsonb(app_private.event_board_keys()),
    'canEdit', w.archived_at is null and public.can_access_work(w.id, 'edit')
      and exists (select 1 from public.terms t where t.id = w.term_id and t.state = 'active'));
end;
$$;

-- p_boards replaces the item's whole set (an empty array takes it off every board).
create function public.set_work_item_boards(p_work_item_id uuid, p_boards text[], p_expected_version integer, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.work_items; actor public.term_memberships; b app_private.work_item_boards; wanted text[]; previous_boards text[];
  created boolean := false; payload jsonb; receipt jsonb;
begin
  select * into w from public.work_items where id = p_work_item_id and kind in ('task', 'deliverable');
  if w.id is null or not public.can_access_work(w.id, 'edit') then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  actor := app_private.request_actor(w.term_id, true);
  if p_request_id is null or p_boards is null or p_expected_version is null or p_expected_version < 0 or cardinality(p_boards) > 10
    or exists (select 1 from unnest(p_boards) k where k is null or not (k = any(app_private.event_board_keys()))) then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  wanted := array(select distinct k from unnest(p_boards) k order by k);
  payload := jsonb_build_array(p_work_item_id, wanted, p_expected_version);
  receipt := app_private.begin_work_command('set_work_item_boards', p_request_id, payload);
  if receipt is not null then return receipt; end if;

  select * into w from public.work_items where id = p_work_item_id for update;
  if w.archived_at is not null or not public.can_access_work(w.id, 'edit') then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  select * into b from app_private.work_item_boards where work_item_id = w.id for update;
  if coalesce(b.version, 0) is distinct from p_expected_version then
    raise exception using errcode = '40001', message = 'command_stale_version';
  end if;
  previous_boards := coalesce(b.boards, '{}'::text[]);
  if b.work_item_id is null then
    insert into app_private.work_item_boards(work_item_id, term_id, boards, updated_by)
      values (w.id, w.term_id, wanted, actor.id) returning * into b;
    created := true;
  elsif b.boards is distinct from wanted then
    update app_private.work_item_boards set boards = wanted, version = version + 1, updated_at = statement_timestamp(), updated_by = actor.id
      where work_item_id = w.id returning * into b;
  end if;
  if created or previous_boards is distinct from b.boards then
    insert into app_private.work_item_board_history(work_item_id, version, term_id, boards_before, boards_after, changed_by)
      values (w.id, b.version, w.term_id, previous_boards, b.boards, actor.id);
  end if;
  return app_private.notification_receipt(w.term_id, 'set_work_item_boards', p_request_id, payload,
    jsonb_build_object('workItemId', w.id, 'boards', to_jsonb(b.boards), 'version', b.version));
end;
$$;

-- Same signature and keys as 20261127310000_event_boards.sql; items are picked by board key.
create or replace function public.read_event_board(p_term_id uuid,p_board text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare board_key text;
begin
  perform app_private.request_actor(p_term_id,false);
  board_key:=case when p_board = any(app_private.event_board_keys()) then p_board end;
  if board_key is null then raise exception using errcode='22023',message='command_validation_failed'; end if;
  return jsonb_build_object(
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'kind',x.kind,'title',x.title,'dueOn',x.due_on,'dueAt',x.due_at,
        'state',x.semantic_category,'stateLabel',x.label,'committee',x.committee) order by x.sort_day nulls last,x.title,x.id)
      from (select w.id,w.kind,w.title,w.due_on,w.due_at,s.semantic_category,s.label,u.name committee,
          coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) sort_day
        from app_private.work_item_boards b join public.work_items w on w.id=b.work_item_id
          join public.status_definitions s on s.id=w.status_id
          left join public.org_units u on u.id=w.lead_unit_id
        where b.term_id=p_term_id and b.boards @> array[board_key] and w.term_id=p_term_id and w.archived_at is null
          and w.kind in ('task','deliverable') and public.can_access_work(w.id,'summary')
        order by sort_day nulls last,w.title,w.id limit 60) x),'[]'::jsonb),
    'sessions',case when board_key='tedify' then coalesce((select jsonb_agg(app_private.tedify_session_json(s)
        order by s.starts_at nulls last,s.room nulls last,s.title,s.id)
      from app_private.tedify_sessions s where s.term_id=p_term_id and s.archived_at is null),'[]'::jsonb) end,
    'canManageSessions',board_key='tedify' and app_private.tedify_manager(p_term_id),
    'refreshedAt',statement_timestamp());
end;
$$;

revoke all on function app_private.event_board_keys() from public, anon, authenticated, service_role;
revoke all on function public.read_work_item_boards(uuid), public.set_work_item_boards(uuid, text[], integer, uuid),
  public.read_event_board(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.read_work_item_boards(uuid), public.set_work_item_boards(uuid, text[], integer, uuid),
  public.read_event_board(uuid, text) to authenticated;

commit;

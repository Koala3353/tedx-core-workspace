-- Task templates for a committee, meeting notes that become tasks, and "When are you free".
-- Tasks made here go through create_task as the signed-in member, so every existing check still applies.
begin;

-- ---------- Tables ----------

create table app_private.task_templates (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  unit_id uuid not null references public.org_units(id),
  name text not null check(length(name) between 1 and 80),
  about text not null default '' check(length(about)<=280),
  steps jsonb not null check(jsonb_typeof(steps)='array' and jsonb_array_length(steps) between 1 and 30 and octet_length(steps::text)<=60000),
  version integer not null default 1,
  created_by uuid not null references public.term_memberships(id),
  updated_by uuid not null references public.term_memberships(id),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  archived_at timestamptz
);
create index task_templates_unit on app_private.task_templates(term_id,unit_id) where archived_at is null;
create index task_templates_unit_fk on app_private.task_templates(unit_id);
create index task_templates_created_by on app_private.task_templates(created_by);
create index task_templates_updated_by on app_private.task_templates(updated_by);

create table app_private.event_notes (
  id uuid primary key references public.work_items(id),
  term_id uuid not null references public.terms(id),
  lines jsonb not null default '[]' check(jsonb_typeof(lines)='array' and jsonb_array_length(lines)<=300 and octet_length(lines::text)<=120000),
  version integer not null default 1,
  updated_by uuid not null references public.term_memberships(id),
  updated_at timestamptz not null default statement_timestamp()
);
create index event_notes_term on app_private.event_notes(term_id);
create index event_notes_updated_by on app_private.event_notes(updated_by);

create table app_private.event_note_tasks (
  id uuid primary key references public.work_items(id),
  event_id uuid not null references app_private.event_notes(id),
  line_id text not null check(length(line_id) between 1 and 40),
  created_by uuid not null references public.term_memberships(id),
  created_at timestamptz not null default statement_timestamp(),
  unique(event_id,line_id)
);
create index event_note_tasks_created_by on app_private.event_note_tasks(created_by);

-- Weekly class hours and dates away. Subject names stay with the owner; heads and PMs get the times only.
create table app_private.member_hours (
  id uuid primary key references public.term_memberships(id),
  blocks jsonb not null default '[]' check(jsonb_typeof(blocks)='array' and jsonb_array_length(blocks)<=80),
  away jsonb not null default '[]' check(jsonb_typeof(away)='array' and jsonb_array_length(away)<=30),
  version integer not null default 1,
  updated_at timestamptz not null default statement_timestamp()
);

do $$
declare relation text;
begin
  foreach relation in array array['task_templates','event_notes','event_note_tasks','member_hours'] loop
    execute format('alter table app_private.%I enable row level security',relation);
    execute format('alter table app_private.%I force row level security',relation);
    execute format('revoke all on app_private.%I from public,anon,authenticated,service_role',relation);
  end loop;
end $$;

-- ---------- Templates ----------

create function app_private.template_steps_valid(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare s jsonb;
begin
  if p is null or jsonb_typeof(p)<>'array' or jsonb_array_length(p) not between 1 and 30 then return false; end if;
  for s in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(s)<>'object' or exists(select 1 from jsonb_object_keys(s) k where k not in ('title','day','notes'))
      or jsonb_typeof(s->'title') is distinct from 'string' or length(btrim(s->>'title')) not between 1 and 200
      or jsonb_typeof(s->'day') is distinct from 'number' or (s->>'day')!~'^[0-9]{1,3}$' or (s->>'day')::integer>365
      or (s ? 'notes' and (jsonb_typeof(s->'notes')<>'string' or length(s->>'notes')>2000)) then return false; end if;
  end loop;
  return true;
end;
$$;

create function app_private.task_template_json(t app_private.task_templates) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',t.id,'unitId',t.unit_id,'name',t.name,'about',t.about,'steps',t.steps,'version',t.version,'updatedAt',t.updated_at)
$$;

create function public.read_task_templates(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform app_private.request_actor(p_term_id,false);
  return jsonb_build_object('items',coalesce((select jsonb_agg(app_private.task_template_json(t) order by lower(t.name),t.id)
    from app_private.task_templates t where t.term_id=p_term_id and t.archived_at is null
      and app_private.committee_link_manager(p_term_id,t.unit_id)),'[]'::jsonb));
end;
$$;

create function public.save_task_template(p_term_id uuid,p_id uuid,p_unit_id uuid,p_values jsonb,p_expected_version integer,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.term_memberships; t app_private.task_templates; payload jsonb; prior jsonb; v_name text; v_about text; archive boolean;
begin
  actor:=app_private.request_actor(p_term_id,true);
  if not coalesce(app_private.committee_link_manager(p_term_id,p_unit_id),false) or app_private.disposition_replay_required(p_term_id) then
    raise exception using errcode='42501',message='command_permission_denied'; end if;
  payload:=jsonb_build_array(p_id,p_unit_id,p_values,p_expected_version);
  prior:=app_private.portal_command_prior(p_term_id,'save_task_template',p_request_id,payload);
  if prior is not null then return prior; end if;
  if p_values is null or jsonb_typeof(p_values)<>'object' or exists(select 1 from jsonb_object_keys(p_values) k where k not in ('name','about','steps','archived'))
    or (p_values ? 'archived' and jsonb_typeof(p_values->'archived')<>'boolean') then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  v_name:=btrim(coalesce(p_values->>'name','')); v_about:=btrim(coalesce(p_values->>'about','')); archive:=coalesce((p_values->>'archived')::boolean,false);
  if length(v_name) not between 1 and 80 or length(v_about)>280 or not app_private.template_steps_valid(p_values->'steps') then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('task_templates:'||p_unit_id::text,0));
  if p_id is null then
    if archive or p_expected_version is not null then raise exception using errcode='22023',message='command_validation_failed'; end if;
    if (select count(*) from app_private.task_templates where term_id=p_term_id and unit_id=p_unit_id and archived_at is null)>=40 then
      raise exception using errcode='22023',message='command_quota_limit'; end if;
    insert into app_private.task_templates(term_id,unit_id,name,about,steps,created_by,updated_by)
      values(p_term_id,p_unit_id,v_name,v_about,p_values->'steps',actor.id,actor.id) returning * into t;
  else
    select * into t from app_private.task_templates where id=p_id and term_id=p_term_id and unit_id=p_unit_id and archived_at is null for update;
    if t.id is null or t.version is distinct from p_expected_version then raise exception using errcode='PT409',message='command_stale_version'; end if;
    update app_private.task_templates set name=v_name,about=v_about,steps=p_values->'steps',version=version+1,updated_by=actor.id,
      updated_at=statement_timestamp(),archived_at=case when archive then statement_timestamp() end where id=t.id returning * into t;
  end if;
  return app_private.portal_command_finish(p_term_id,'save_task_template',p_request_id,payload,
    app_private.task_template_json(t)||jsonb_build_object('archived',t.archived_at is not null));
end;
$$;

-- Gives out a whole set at once: either every task is created or none is.
create function public.create_task_set(p_term_id uuid,p_unit_id uuid,p_tasks jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item jsonb; i integer:=0; made jsonb:='[]'; receipt jsonb; prior jsonb; payload jsonb;
begin
  perform app_private.request_actor(p_term_id,true);
  if not coalesce(app_private.committee_link_manager(p_term_id,p_unit_id),false) then
    raise exception using errcode='42501',message='command_permission_denied'; end if;
  payload:=jsonb_build_array(p_unit_id,p_tasks);
  prior:=app_private.portal_command_prior(p_term_id,'create_task_set',p_request_id,payload);
  if prior is not null then return prior; end if;
  if p_tasks is null or jsonb_typeof(p_tasks)<>'array' or jsonb_array_length(p_tasks) not between 1 and 30 then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  for item in select value from jsonb_array_elements(p_tasks) loop
    if jsonb_typeof(item)<>'object' or exists(select 1 from jsonb_object_keys(item) k where k not in ('title','notes','dueOn','assigneeId')) then
      raise exception using errcode='22023',message='command_validation_failed'; end if;
    i:=i+1;
    receipt:=public.create_task(p_term_id,jsonb_build_object('title',item->>'title','summary','','body',coalesce(item->>'notes',''),'parentId',null,
      'dueOn',item->'dueOn','dueAt',null,'classification','restricted','taskType','ordinary','checklist','[]'::jsonb,'leadUnitId',p_unit_id,
      'assigneeId',item->'assigneeId','assignedUnitId',p_unit_id,'collaborators','[]'::jsonb,'reason','Created from a template'),
      md5(p_request_id::text||':'||i)::uuid);
    made:=made||jsonb_build_array(receipt->'workItemId');
  end loop;
  return app_private.portal_command_finish(p_term_id,'create_task_set',p_request_id,payload,jsonb_build_object('created',i,'ids',made));
end;
$$;

-- ---------- Meeting notes ----------

-- Who may read: anyone who sees the event's full details. Who may write: people who can edit the event,
-- members of the committee for a committee meeting, and committee heads for a meeting of the whole team.
create function app_private.event_notes_access(p_term uuid,p_event uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare e jsonb;
begin
  e:=app_private.p46_read_read_calendar_event(p_term,'local:'||p_event);
  if e is null or coalesce(e->>'detail','full')<>'full' or coalesce(e->'redacted','[]'::jsonb) ? 'description' then return null; end if;
  if coalesce((e->>'canEdit')::boolean,false)
    or (e->>'visibility'='unit' and app_private.committee_link_reader(p_term,(e->>'unitId')::uuid))
    or (e->>'visibility'='core' and (app_private.full_admin(p_term) or exists(select 1 from public.org_units u
      where u.term_id=p_term and u.archived_at is null and public.has_capability(p_term,'committee.manage',u.id)))) then return 'write'; end if;
  return 'read';
end;
$$;

create function app_private.event_notes_json(p_event uuid,p_access text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('canWrite',p_access='write','version',coalesce(n.version,0),'lines',coalesce(n.lines,'[]'::jsonb),
    'updatedAt',n.updated_at,'updatedBy',case when n.id is not null then app_private.member_name(n.updated_by) end,
    'tasks',coalesce((select jsonb_agg(case when public.can_access_work(w.id,'detail') then jsonb_build_object('lineId',x.line_id,'id',w.id,'title',w.title,
        'state',t.workflow_state,'assignee',t.assignee_name,'dueOn',to_char(app_private.work_due_day(w),'YYYY-MM-DD'))
        else jsonb_build_object('lineId',x.line_id,'id',null) end order by x.created_at,x.id)
      from app_private.event_note_tasks x join public.work_items w on w.id=x.id join public.tasks t on t.work_item_id=w.id
      where x.event_id=p_event and w.archived_at is null),'[]'::jsonb))
  from (select p_event event_id) base left join app_private.event_notes n on n.id=base.event_id
$$;

create function public.read_event_notes(p_term_id uuid,p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare access text;
begin
  perform app_private.request_actor(p_term_id,false);
  access:=app_private.event_notes_access(p_term_id,p_event_id);
  if access is null then return null; end if;
  return app_private.event_notes_json(p_event_id,access);
end;
$$;

create function public.save_event_notes(p_term_id uuid,p_event_id uuid,p_lines jsonb,p_expected_version integer,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.term_memberships; n app_private.event_notes; payload jsonb; prior jsonb;
begin
  actor:=app_private.request_actor(p_term_id,true);
  if app_private.event_notes_access(p_term_id,p_event_id) is distinct from 'write' or app_private.disposition_replay_required(p_term_id) then
    raise exception using errcode='42501',message='command_permission_denied'; end if;
  payload:=jsonb_build_array(p_event_id,p_lines,p_expected_version);
  prior:=app_private.portal_command_prior(p_term_id,'save_event_notes',p_request_id,payload);
  if prior is not null then return prior; end if;
  if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)>300
    or exists(select 1 from jsonb_array_elements(p_lines) l where jsonb_typeof(l.value)<>'object' or jsonb_typeof(l.value->'id') is distinct from 'string'
      or jsonb_typeof(l.value->'text') is distinct from 'string' or length(l.value->>'id') not between 1 and 40 or length(l.value->>'text')>1000
      or (select count(*) from jsonb_object_keys(l.value))<>2)
    or (select count(distinct l.value->>'id') from jsonb_array_elements(p_lines) l)<>jsonb_array_length(p_lines) then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('event_notes:'||p_event_id::text,0));
  select * into n from app_private.event_notes where id=p_event_id for update;
  if coalesce(n.version,0) is distinct from p_expected_version then raise exception using errcode='PT409',message='command_stale_version'; end if;
  if n.id is null then
    insert into app_private.event_notes(id,term_id,lines,updated_by) values(p_event_id,p_term_id,p_lines,actor.id);
  else
    update app_private.event_notes set lines=p_lines,version=version+1,updated_by=actor.id,updated_at=statement_timestamp() where id=p_event_id;
  end if;
  return app_private.portal_command_finish(p_term_id,'save_event_notes',p_request_id,payload,app_private.event_notes_json(p_event_id,'write'));
end;
$$;

-- Turns one line into a task. The same line can only be turned into a task once.
create function public.create_note_task(p_term_id uuid,p_event_id uuid,p_line_id text,p_task jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.term_memberships; receipt jsonb; payload jsonb; prior jsonb; access text; unit uuid;
begin
  actor:=app_private.request_actor(p_term_id,true);
  access:=app_private.event_notes_access(p_term_id,p_event_id);
  if access is distinct from 'write' then raise exception using errcode='42501',message='command_permission_denied'; end if;
  payload:=jsonb_build_array(p_event_id,p_line_id,p_task);
  prior:=app_private.portal_command_prior(p_term_id,'create_note_task',p_request_id,payload);
  if prior is not null then return prior; end if;
  if p_task is null or jsonb_typeof(p_task)<>'object' or exists(select 1 from jsonb_object_keys(p_task) k where k not in ('title','dueOn','assigneeId','unitId')) then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('event_notes:'||p_event_id::text,0));
  if not exists(select 1 from app_private.event_notes n,jsonb_array_elements(n.lines) l where n.id=p_event_id and l.value->>'id'=p_line_id)
    or exists(select 1 from app_private.event_note_tasks where event_id=p_event_id and line_id=p_line_id) then
    raise exception using errcode='PT409',message='command_stale_version'; end if;
  unit:=(p_task->>'unitId')::uuid;
  receipt:=public.create_task(p_term_id,jsonb_build_object('title',p_task->>'title','summary','','body','','parentId',null,
    'dueOn',p_task->'dueOn','dueAt',null,'classification','restricted','taskType','ordinary','checklist','[]'::jsonb,'leadUnitId',unit,
    'assigneeId',p_task->'assigneeId','assignedUnitId',unit,'collaborators','[]'::jsonb,'reason','Created from meeting notes'),
    md5(p_request_id::text||':task')::uuid);
  insert into app_private.event_note_tasks(id,event_id,line_id,created_by) values((receipt->>'workItemId')::uuid,p_event_id,p_line_id,actor.id);
  return app_private.portal_command_finish(p_term_id,'create_note_task',p_request_id,payload,app_private.event_notes_json(p_event_id,access));
end;
$$;

-- ---------- When are you free ----------

create function app_private.member_hours_valid(p_blocks jsonb,p_away jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare b jsonb; a date; z date;
begin
  if p_blocks is null or p_away is null or jsonb_typeof(p_blocks)<>'array' or jsonb_typeof(p_away)<>'array' or jsonb_array_length(p_blocks)>80 or jsonb_array_length(p_away)>30 then return false; end if;
  for b in select value from jsonb_array_elements(p_blocks) loop
    if jsonb_typeof(b)<>'object' or exists(select 1 from jsonb_object_keys(b) k where k not in ('day','start','end','label'))
      or coalesce(b->>'day','')!~'^[1-7]$' or coalesce(b->>'start','')!~'^[0-9]{1,4}$' or coalesce(b->>'end','')!~'^[0-9]{1,4}$'
      or (b->>'start')::integer>=(b->>'end')::integer or (b->>'end')::integer>1440
      or (b ? 'label' and (jsonb_typeof(b->'label')<>'string' or length(b->>'label')>60)) then return false; end if;
  end loop;
  for b in select value from jsonb_array_elements(p_away) loop
    if jsonb_typeof(b)<>'object' or exists(select 1 from jsonb_object_keys(b) k where k not in ('from','to','kind'))
      or coalesce(b->>'kind','') not in ('exams','away') or coalesce(b->>'from','')!~'^\d{4}-\d{2}-\d{2}$' or coalesce(b->>'to','')!~'^\d{4}-\d{2}-\d{2}$' then return false; end if;
    begin a:=(b->>'from')::date; z:=(b->>'to')::date; exception when others then return false; end;
    if z<a or z>a+120 then return false; end if;
  end loop;
  return true;
end;
$$;

create function app_private.member_hours_json(p_membership uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_build_object('blocks',h.blocks,'away',h.away,'version',h.version,'updatedAt',h.updated_at)
    from app_private.member_hours h where h.id=p_membership),jsonb_build_object('blocks','[]'::jsonb,'away','[]'::jsonb,'version',0,'updatedAt',null))
$$;

create function public.read_my_hours(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin return app_private.member_hours_json((app_private.request_actor(p_term_id,false)).id); end;
$$;

-- p_values null removes everything the member shared.
create function public.save_my_hours(p_term_id uuid,p_values jsonb,p_expected_version integer,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.term_memberships; h app_private.member_hours;
begin
  actor:=app_private.request_actor(p_term_id,true);
  if p_request_id is null or app_private.disposition_replay_required(p_term_id) then raise exception using errcode='42501',message='command_permission_denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('member_hours:'||actor.id::text,0));
  select * into h from app_private.member_hours where id=actor.id for update;
  if p_values is null then delete from app_private.member_hours where id=actor.id; return app_private.member_hours_json(actor.id); end if;
  if jsonb_typeof(p_values)<>'object' or exists(select 1 from jsonb_object_keys(p_values) k where k not in ('blocks','away'))
    or not app_private.member_hours_valid(p_values->'blocks',p_values->'away') then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  -- A repeated send of the same hours is fine; a different change from another device is not.
  if coalesce(h.version,0) is distinct from p_expected_version then
    if h.blocks=p_values->'blocks' and h.away=p_values->'away' then return app_private.member_hours_json(actor.id); end if;
    raise exception using errcode='PT409',message='command_stale_version';
  end if;
  insert into app_private.member_hours(id,blocks,away) values(actor.id,p_values->'blocks',p_values->'away')
    on conflict(id) do update set blocks=excluded.blocks,away=excluded.away,version=app_private.member_hours.version+1,updated_at=statement_timestamp();
  return app_private.member_hours_json(actor.id);
end;
$$;

-- A head gets the people in the committees they lead; PMs get everyone. Subject names are never included.
create function public.read_team_hours(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare everyone boolean; units uuid[];
begin
  perform app_private.request_actor(p_term_id,false);
  everyone:=app_private.full_admin(p_term_id) or coalesce(public.has_capability(p_term_id,'roles.manage'),false);
  select coalesce(array_agg(u.id),'{}') into units from public.org_units u where u.term_id=p_term_id and u.archived_at is null
    and (everyone or public.has_capability(p_term_id,'committee.manage',u.id));
  if not everyone and cardinality(units)=0 then raise exception using errcode='42501',message='command_permission_denied'; end if;
  return jsonb_build_object(
    'units',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) order by u.name) from public.org_units u where u.id=any(units)
      and exists(select 1 from public.unit_memberships d where d.unit_id=u.id and d.status='active')),'[]'::jsonb),
    'people',coalesce((select jsonb_agg(jsonb_build_object('memberId',m.member_id,'name',app_private.member_name(m.id),'units',p.unit_ids,
        'shared',h.id is not null,'updatedAt',h.updated_at,
        'blocks',coalesce((select jsonb_agg(jsonb_build_object('day',b.value->'day','start',b.value->'start','end',b.value->'end')) from jsonb_array_elements(h.blocks) b),'[]'::jsonb),
        'away',coalesce(h.away,'[]'::jsonb)) order by app_private.member_name(m.id),m.id)
      from (select d.term_membership_id,jsonb_agg(distinct d.unit_id) unit_ids from public.unit_memberships d
        where d.term_id=p_term_id and d.unit_id=any(units) and d.status='active' and d.effective_from<=statement_timestamp() and d.effective_to>statement_timestamp()
        group by d.term_membership_id) p
      join public.term_memberships m on m.id=p.term_membership_id and m.status='active' and m.membership_kind='core' and m.ends_at>statement_timestamp()
      left join app_private.member_hours h on h.id=m.id),'[]'::jsonb));
end;
$$;

-- ---------- Grants ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where (p.pronamespace='app_private'::regnamespace and p.proname in ('template_steps_valid','task_template_json',
      'event_notes_access','event_notes_json','member_hours_valid','member_hours_json'))
    or (p.pronamespace='public'::regnamespace and p.proname in ('read_task_templates','save_task_template','create_task_set','read_event_notes','save_event_notes',
      'create_note_task','read_my_hours','save_my_hours','read_team_hours'))
  loop execute format('revoke all on function %s from public,anon,authenticated,service_role',f); end loop;
end $$;
grant execute on function public.read_task_templates(uuid),public.save_task_template(uuid,uuid,uuid,jsonb,integer,uuid),public.create_task_set(uuid,uuid,jsonb,uuid),
  public.read_event_notes(uuid,uuid),public.save_event_notes(uuid,uuid,jsonb,integer,uuid),public.create_note_task(uuid,uuid,text,jsonb,uuid),
  public.read_my_hours(uuid),public.save_my_hours(uuid,jsonb,integer,uuid),public.read_team_hours(uuid) to authenticated;

-- ---------- Privacy registry ----------

insert into app_private.disposition_sources(source_key,category,scope_kind,key_columns,query_sql,structure_hash,preserve)
select 'app_private.'||source,category,'term',array['id'],
  format('select app_private.disposition_key(%L,array[x.id::text]) target_hash,
    %L category,null::uuid root_id,app_private.retention_is_held($1,%L,null::uuid,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.%I x
    join public.term_memberships m on m.id=x.%I where m.term_id=$1',
    'app_private.'||source,category,category,source,member_column),
  app_private.disposition_structure('app_private.'||source),false
from (values
  ('task_templates','privacy','created_by'),
  ('event_notes','privacy','updated_by'),
  ('event_note_tasks','privacy','created_by'),
  ('member_hours','privacy','id')
) definitions(source,category,member_column);

commit;

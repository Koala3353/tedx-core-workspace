-- Core Google Calendar mirror (feature request b4d4a58c, 2026-12-10, Glenn: "Calendar sync to Core Google
-- Calendar"). The approved-target sync from 20261116122000 published single core events one at a time by hand.
-- It now mirrors the whole core schedule automatically:
--  * core calendar events (confirmed, core visibility), and
--  * tasks and deliverables that everyone in the committee may see (classification 'ordinary'), not cancelled,
--    with a due date. A planned start makes the entry span the working period.
-- Every entry is an all-day event titled "[CODE] Title" ("[CORE-WIDE] Title" without a lead committee),
-- coloured per committee, with the summary and body as its description. People assigned to a task or
-- deliverable are added as guests (decided by the owner, 2026-12-10).
-- The desired state is recomputed by calendar_sync_job('reconcile'); changed entries are queued by payload hash,
-- and entries that no longer qualify are removed. Restricted ("only the people on this task") items are never sent.
begin;

-- Mappings now cover any work item, and carry the payload they will publish.
do $$ declare c text; begin
  select conname into c from pg_constraint
    where conrelid='app_private.calendar_sync_mappings'::regclass and contype='f' and confrelid='public.calendar_events'::regclass;
  if c is not null then execute format('alter table app_private.calendar_sync_mappings drop constraint %I',c); end if;
end $$;
alter table app_private.calendar_sync_mappings
  add constraint calendar_sync_mappings_work_item_fk foreign key (work_item_id) references public.work_items(id),
  add column payload jsonb check(payload is null or jsonb_typeof(payload)='object'),
  add column payload_hash text check(payload_hash ~ '^[a-f0-9]{32}$');

-- Google Calendar colour per committee: {"<unit uuid>":"1".."11","core":"1".."11"}.
alter table app_private.calendar_sync_targets
  add column colors jsonb not null default '{}'::jsonb check(jsonb_typeof(colors)='object');

-- Updates are picked up by reconcile now, not per-event triggers.
drop trigger if exists calendar_sync_source_update on public.calendar_events;
drop function if exists app_private.calendar_sync_source_changed();

create function app_private.calendar_sync_desired(p_term uuid)
returns table(work_item_id uuid, payload jsonb) language sql stable security definer set search_path='' as $$
  with target as (select colors from app_private.calendar_sync_targets where term_id=p_term),
  events as (
    select w.id,w.lead_unit_id,e.title,coalesce(e.description,'') as body,
      case when e.all_day then e.start_on else (e.starts_at at time zone 'Asia/Manila')::date end as start_on,
      case when e.all_day then e.end_on else ((e.ends_at-interval '1 second') at time zone 'Asia/Manila')::date+1 end as end_on,
      '/calendar'::text as path,'[]'::jsonb as guests
    from public.work_items w join public.calendar_events e on e.work_item_id=w.id
    where w.term_id=p_term and w.archived_at is null and e.visibility='core' and e.state='confirmed'
  ),
  work as (
    select w.id,w.lead_unit_id,w.title,
      left(btrim(concat_ws(E'\n\n',nullif(btrim(w.safe_summary),''),nullif(btrim(coalesce(t.body,d.body)),''))),4000) as body,
      least(coalesce(w.planned_start_on,due.day),due.day) as start_on,due.day+1 as end_on,
      case when w.kind='deliverable' then '/deliverables/' else '/tasks/' end||w.id as path,
      coalesce((select jsonb_agg(distinct lower(m.email) order by lower(m.email)) from public.members m
        where m.account_state='active' and m.email is not null and (m.id=t.assignee_id
          or (w.kind='deliverable' and m.id=w.owner_member_id)
          or exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=m.id))),'[]') as guests
    from public.work_items w
    left join public.tasks t on t.work_item_id=w.id
    left join public.deliverables d on d.work_item_id=w.id
    cross join lateral (select coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) as day) due
    where w.term_id=p_term and w.archived_at is null and w.kind in ('task','deliverable') and w.classification='ordinary'
      and due.day is not null and coalesce(t.workflow_state,d.workflow_state,'') <> 'cancelled'
  )
  select x.id,jsonb_build_object(
      'title',left('['||coalesce(u.code,'CORE-WIDE')||'] '||x.title,1000),
      'startOn',x.start_on,'endOn',greatest(x.end_on,x.start_on+1),
      'description',x.body,'path',x.path,
      'colorId',(select nullif(colors->>coalesce(x.lead_unit_id::text,'core'),'') from target),
      'guests',x.guests)
  from (select * from events union all select * from work) x
  left join public.org_units u on u.id=x.lead_unit_id and u.archived_at is null
  where x.start_on is not null and x.end_on is not null;
$$;

create function app_private.calendar_sync_reconcile(p_term uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare queued integer:=0; changed integer;
begin
  create temp table if not exists pg_temp.calendar_sync_wanted(work_item_id uuid primary key,payload jsonb,payload_hash text) on commit drop;
  truncate pg_temp.calendar_sync_wanted;
  insert into pg_temp.calendar_sync_wanted select d.work_item_id,d.payload,md5(d.payload::text) from app_private.calendar_sync_desired(p_term) d;
  insert into app_private.calendar_sync_mappings as m(work_item_id,term_id,desired_version,tombstone,payload,payload_hash)
    select work_item_id,p_term,1,false,payload,payload_hash from pg_temp.calendar_sync_wanted
  on conflict(work_item_id) do update set desired_version=m.desired_version+1,tombstone=false,payload=excluded.payload,
    payload_hash=excluded.payload_hash,state='queued',attempts=0,next_attempt_at=statement_timestamp()
  where m.payload_hash is distinct from excluded.payload_hash or m.tombstone;
  get diagnostics queued=row_count;
  update app_private.calendar_sync_mappings m set tombstone=true,desired_version=m.desired_version+1,state='queued',
    attempts=0,next_attempt_at=statement_timestamp()
  where m.term_id=p_term and not m.tombstone and not exists(select 1 from pg_temp.calendar_sync_wanted w where w.work_item_id=m.work_item_id);
  get diagnostics changed=row_count;
  truncate pg_temp.calendar_sync_wanted;
  return queued+changed;
end;
$$;
revoke all on function app_private.calendar_sync_desired(uuid),app_private.calendar_sync_reconcile(uuid) from public,anon,authenticated,service_role;

-- The manual per-event publish now refreshes the whole mirror.
create or replace function public.calendar_sync_queue(p_term_id uuid,p_event_id uuid,p_version integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target app_private.calendar_sync_targets;
begin
  select * into target from app_private.calendar_sync_targets where term_id=p_term_id for update;
  if not found or not app_private.calendar_sync_manager(target) then raise exception using errcode='42501',message='command_permission_denied'; end if;
  perform app_private.calendar_sync_reconcile(p_term_id);
  return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.calendar_sync_job(p_term_id uuid,p_action text,p_event_id uuid default null,
  p_lease uuid default null,p_generation uuid default null,p_version integer default null,
  p_outcome text default null,p_etag text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target app_private.calendar_sync_targets; job app_private.calendar_sync_mappings; obsolete boolean;
begin
  select * into target from app_private.calendar_sync_targets where term_id=p_term_id for update;
  if not found or target.state<>'connected' or app_private.calendar_sync_target_live(target) is not true
    or target.generation is distinct from p_generation then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  if p_action='reconcile' then
    return jsonb_build_object('queued',app_private.calendar_sync_reconcile(p_term_id));
  end if;
  if p_action in ('claim','claim_removal') then
    select * into job from app_private.calendar_sync_mappings m
      where m.term_id=p_term_id and (p_event_id is null or m.work_item_id=p_event_id)
        and ((p_action='claim' and m.state in ('queued','retry'))
          or (p_action='claim_removal' and p_event_id is null and m.tombstone and m.state='conflict'))
        and m.next_attempt_at<=statement_timestamp() and (m.lease is null or m.lease_until<=statement_timestamp())
        and (m.tombstone or m.payload is not null)
      order by m.next_attempt_at,m.work_item_id limit 1 for update skip locked;
    if not found then return null; end if;
    update app_private.calendar_sync_mappings set lease=gen_random_uuid(),lease_until=statement_timestamp()+interval '90 seconds',
      claimed_version=desired_version,claimed_tombstone=tombstone
      where work_item_id=job.work_item_id returning * into job;
    return jsonb_build_object('work',job.work_item_id,'lease',job.lease,'generation',target.generation,
      'id',job.remote_event_id,'version',job.claimed_version,'tombstone',job.claimed_tombstone,'etag',job.etag,
      'event',case when not job.claimed_tombstone then job.payload end);
  end if;

  select * into job from app_private.calendar_sync_mappings where term_id=p_term_id and work_item_id=p_event_id
    and lease=p_lease and lease_until>statement_timestamp() and claimed_version=p_version for update;
  if not found then raise exception using errcode='40001',message='command_stale_version'; end if;
  if p_action='verify' then
    if job.desired_version<>job.claimed_version or job.tombstone<>job.claimed_tombstone then
      raise exception using errcode='40001',message='command_stale_version';
    end if;
    return jsonb_build_object('ok',true);
  end if;
  if p_action<>'finish' or p_outcome is null or p_outcome not in ('verified','retry','conflict','reconnect')
    or (p_outcome='verified' and (p_etag is null)<>job.claimed_tombstone) then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  if p_outcome='reconnect' then
    update app_private.calendar_sync_targets set state='reconnect'
      where term_id=p_term_id and generation=p_generation and state='connected';
  end if;
  obsolete:=job.desired_version<>job.claimed_version or job.tombstone<>job.claimed_tombstone;
  update app_private.calendar_sync_mappings set
    applied_version=case when p_outcome='verified' then job.claimed_version else applied_version end,
    etag=case when p_outcome='verified' then p_etag else etag end,
    last_verified_at=case when p_outcome='verified' then statement_timestamp() else last_verified_at end,
    attempts=case when p_outcome='retry' and not obsolete then least(8,attempts+1) else 0 end,
    next_attempt_at=case when p_outcome='retry' and not obsolete then statement_timestamp()+least(3600,30*(2^attempts))*interval '1 second'
      else statement_timestamp() end,
    state=case when obsolete then 'queued'
      when p_outcome='verified' then case when job.tombstone then 'removed' else 'current' end
      when p_outcome='retry' and attempts>=7 then 'conflict' else p_outcome end,
    lease=null,lease_until=null,claimed_version=null,claimed_tombstone=null
    where work_item_id=job.work_item_id;
  return jsonb_build_object('ok',true);
end;
$$;

-- The scheduled worker: which connected targets to run, and as which custodian.
create function public.calendar_sync_worker_targets()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('term',t.term_id,'subject',p.auth_user_id)),'[]')
  from app_private.calendar_sync_targets t
  join public.term_memberships m on m.id=t.custodian_id join public.members p on p.id=m.member_id
  where t.state='connected' and app_private.calendar_sync_target_live(t) and p.auth_user_id is not null;
$$;
revoke all on function public.calendar_sync_worker_targets() from public,anon,authenticated,service_role;
grant execute on function public.calendar_sync_worker_targets() to service_role;

-- Status for the settings card: the custodian and full admins see it; only the custodian connects.
create or replace function public.calendar_sync_status(p_term_id uuid,p_event_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  target app_private.calendar_sync_targets;
  mapping app_private.calendar_sync_mappings;
  can_manage boolean;
  admin boolean;
begin
  perform app_private.request_actor(p_term_id,false);
  select * into target from app_private.calendar_sync_targets where term_id=p_term_id;
  if not found then return null; end if;
  can_manage:=app_private.calendar_sync_manager(target);
  admin:=app_private.full_admin(p_term_id);
  if p_event_id is null then
    if not can_manage and not admin then return null; end if;
  else
    if not exists(select 1 from public.work_items work join public.calendar_events event on event.work_item_id=work.id
      where work.id=p_event_id and work.term_id=p_term_id and work.archived_at is null and event.visibility='core'
        and app_private.calendar_visible(work,event)) then return null; end if;
    select * into mapping from app_private.calendar_sync_mappings where work_item_id=p_event_id and term_id=p_term_id;
    if not found and not can_manage then return null; end if;
  end if;
  return jsonb_build_object('calendar',target.label,'canManage',can_manage,'canColor',can_manage or admin,
    'connection',case when app_private.calendar_sync_target_live(target) is not true then 'reconnect' else target.state end,
    'state',mapping.state,'tombstone',coalesce(mapping.tombstone,false),'lastVerifiedAt',mapping.last_verified_at,
    'pausedRemoval',p_event_id is null and exists(select 1 from app_private.calendar_sync_mappings
      where term_id=p_term_id and tombstone and state='conflict'),
    'counts',case when p_event_id is null then jsonb_build_object(
      'published',(select count(*) from app_private.calendar_sync_mappings where term_id=p_term_id and state='current' and not tombstone),
      'waiting',(select count(*) from app_private.calendar_sync_mappings where term_id=p_term_id and state in ('queued','retry')),
      'stuck',(select count(*) from app_private.calendar_sync_mappings where term_id=p_term_id and state in ('conflict','reconnect'))) end);
end;
$$;

-- Committee colours: read with p_colors null, save with an object of {"<unit id>"|"core": "1".."11"}.
create function public.calendar_sync_colors(p_term_id uuid,p_colors jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target app_private.calendar_sync_targets;
begin
  perform app_private.request_actor(p_term_id,p_colors is not null);
  select * into target from app_private.calendar_sync_targets where term_id=p_term_id for update;
  if not found then return null; end if;
  if not (app_private.calendar_sync_manager(target) or app_private.full_admin(p_term_id)) then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  if p_colors is not null then
    if jsonb_typeof(p_colors)<>'object' or exists(select 1 from jsonb_each(p_colors) e
      where jsonb_typeof(e.value)<>'string' or e.value#>>'{}' !~ '^([1-9]|1[01])$'
        or (e.key<>'core' and not exists(select 1 from public.org_units u where u.term_id=p_term_id and u.archived_at is null and u.id::text=e.key)))
    then raise exception using errcode='22023',message='command_validation_failed'; end if;
    update app_private.calendar_sync_targets set colors=p_colors where term_id=p_term_id returning * into target;
    if target.state='connected' then perform app_private.calendar_sync_reconcile(p_term_id); end if;
  end if;
  return jsonb_build_object('colors',target.colors,'units',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'code',u.code,'name',u.name) order by u.name)
    from public.org_units u where u.term_id=p_term_id and u.archived_at is null),'[]'));
end;
$$;
revoke all on function public.calendar_sync_colors(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.calendar_sync_colors(uuid,jsonb) to authenticated;

update app_private.disposition_sources set structure_hash=app_private.disposition_structure(source_key)
  where source_key in ('app_private.calendar_sync_targets','app_private.calendar_sync_mappings');

commit;

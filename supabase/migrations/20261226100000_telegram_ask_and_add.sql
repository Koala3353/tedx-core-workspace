-- Telegram bot, round 2: ask it things (/today, /week, /links), "More time" and "I'm stuck" on tasks,
-- a Monday summary for heads and PMs, and /add with a confirmation before anything is saved.
--
-- Everything a member does here runs the same commands as the app, as that member (telegram_as_member),
-- so scope, version and state checks still apply. New buttons are single-use hashed tokens like the old
-- ones. Applied before the functions are deployed: the deployed webhook and dispatcher ignore the extra
-- fields that telegram_job_items and telegram_daily now return.
begin;

-- ---------- Asking for more time (also usable from the app) ----------

create table app_private.more_time_requests (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  work_item_id uuid not null references public.work_items(id),
  requester_id uuid not null references public.term_memberships(id),
  current_due date not null,
  proposed_due date not null,
  note text check(note is null or length(note) between 1 and 500),
  state text not null default 'waiting' check(state in ('waiting','agreed','refused','replaced')),
  decided_by uuid references public.term_memberships(id),
  decided_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  check(proposed_due>current_due),
  check((state in ('agreed','refused'))=(decided_by is not null))
);
create unique index more_time_requests_one_waiting on app_private.more_time_requests(work_item_id) where state='waiting';
create index more_time_requests_term on app_private.more_time_requests(term_id,created_at) where state='waiting';
create index more_time_requests_requester on app_private.more_time_requests(requester_id);
create index more_time_requests_decider on app_private.more_time_requests(decided_by) where decided_by is not null;

-- One open conversation per chat: a task being typed with /add, or the reason someone is stuck.
create table app_private.telegram_drafts (
  membership_id uuid primary key references app_private.telegram_links(membership_id),
  id uuid not null unique default gen_random_uuid(),
  kind text not null check(kind in ('add','stuck')),
  waiting text check(waiting in ('title','person','reason')),
  target_id uuid,
  title text check(title is null or length(title) between 1 and 200),
  due_on date,
  assignee_id uuid references public.members(id),
  unit_id uuid references public.org_units(id),
  expires_at timestamptz not null,
  check((kind='stuck')=(target_id is not null)),
  check((assignee_id is null)=(unit_id is null) or kind='add')
);
create index telegram_drafts_assignee on app_private.telegram_drafts(assignee_id) where assignee_id is not null;
create index telegram_drafts_unit on app_private.telegram_drafts(unit_id) where unit_id is not null;

-- Monday summary: one per linked head or PM per week. Same lease rules as telegram_daily_jobs.
create table app_private.telegram_weekly_jobs (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references app_private.telegram_links(membership_id),
  generation uuid not null,
  week_start date not null check(extract(isodow from week_start)=1),
  state text not null default 'waiting' check(state in ('waiting','sending','sent','skipped','relink','failed','uncertain')),
  run_at timestamptz not null default statement_timestamp(),
  lease uuid,
  lease_until timestamptz,
  attempts integer not null default 0 check(attempts between 0 and 4),
  updated_at timestamptz not null default statement_timestamp(),
  check((state='sending')=(lease is not null) and (lease is null)=(lease_until is null)),
  unique(membership_id,week_start)
);
create index telegram_weekly_jobs_ready on app_private.telegram_weekly_jobs(run_at,id) where state='waiting';
create index telegram_weekly_jobs_in_flight on app_private.telegram_weekly_jobs(lease_until,id) where state='sending';

do $$
declare relation text;
begin
  foreach relation in array array['more_time_requests','telegram_drafts','telegram_weekly_jobs'] loop
    execute format('alter table app_private.%I enable row level security',relation);
    execute format('alter table app_private.%I force row level security',relation);
    execute format('revoke all on app_private.%I from public,anon,authenticated,service_role',relation);
  end loop;
end $$;

-- ---------- New button actions ----------

alter table app_private.telegram_action_tokens
  add column detail jsonb check(detail is null or (jsonb_typeof(detail)='object' and octet_length(detail::text)<=1000)),
  drop constraint telegram_action_tokens_action_check,
  drop constraint telegram_action_tokens_target_kind_check,
  drop constraint telegram_action_tokens_result_check;
alter table app_private.telegram_action_tokens
  add constraint telegram_action_tokens_action_check check(action in ('done','snooze','ack','more','ask_time','stuck','stuck_reason',
    'agree','refuse','add_save','add_cancel','add_other','add_person')),
  add constraint telegram_action_tokens_target_kind_check check(target_kind in ('task','deliverable','announcement','more_time','draft')),
  add constraint telegram_action_tokens_result_check check(result in ('done','snoozed','acknowledged','choose_time','asked','moved',
    'ask_reason','stuck','agreed','refused','changed','draft','people','added','cancelled','gone'));

create function app_private.telegram_mint(p_link app_private.telegram_links,p_action text,p_kind text,p_target uuid,p_material uuid,p_detail jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text,'-','');
begin
  insert into app_private.telegram_action_tokens(token_hash,membership_id,generation,action,target_kind,target_id,material_id,detail,expires_at)
    values(encode(sha256(convert_to(token,'UTF8')),'hex'),p_link.membership_id,p_link.generation,p_action,p_kind,p_target,p_material,p_detail,
      statement_timestamp()+interval '48 hours');
  return token;
end;
$$;

-- ---------- Shared pieces ----------

create function app_private.work_due_day(w public.work_items) returns date
language sql stable set search_path='' as $$
  select coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date)
$$;

-- Who decides on a task: its heads (never the person asking), else the project managers.
create function app_private.task_deciders(p_work uuid,p_requester uuid) returns table(member_id uuid)
language sql stable security definer set search_path='' as $$
  with heads as (select h.member_id from app_private.task_review_heads(p_work) h where h.member_id is distinct from p_requester)
  select heads.member_id from heads
  union
  select p.member_id from app_private.task_review_pms(p_work) p
    where p.member_id is distinct from p_requester and not exists(select 1 from heads)
$$;

-- The member's own press already told them what happened, so the usual "task updated" alert to the owner
-- is left out. The audit event stays as it is.
create function app_private.quiet_work_event(p_command text,p_request uuid,p_event text) returns void
language sql security definer set search_path='' as $$
  update public.outbox_jobs set event_type=p_event
    where event_id=(select id from public.audit_events where actor_id=auth.uid() and action=p_command and request_id=p_request)
$$;

-- Move a due date through update_task, as the signed-in member, with everything else unchanged.
create function app_private.task_move_due(p_task uuid,p_due date,p_reason text,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.work_items; t public.tasks; result jsonb;
begin
  select * into w from public.work_items where id=p_task and kind='task';
  select * into t from public.tasks where work_item_id=p_task;
  if w.id is null or t.work_item_id is null then raise exception using errcode='42501',message='command_permission_denied'; end if;
  result:=public.update_task(p_task,jsonb_build_object('title',w.title,'summary',w.safe_summary,'body',t.body,
    'leadUnitId',w.lead_unit_id,'parentId',w.parent_work_item_id,
    'dueOn',case when w.due_at is null then to_char(p_due,'YYYY-MM-DD') end,
    'dueAt',case when w.due_at is not null then to_char(((p_due+(w.due_at at time zone 'Asia/Manila')::time) at time zone 'Asia/Manila')
      at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'assigneeId',t.assignee_id,'assignedUnitId',t.assigned_unit_id,
    'collaborators',coalesce((select jsonb_agg(c.member_id::text order by c.member_id) from public.task_collaborators c where c.work_item_id=p_task),'[]'::jsonb),
    'checklist',t.checklist,'taskType',t.task_type,'classification',w.classification,'reason',left(p_reason,2000)),w.version,p_request);
  perform app_private.quiet_work_event('update_task',p_request,'update_task_due_agreed');
  return result;
end;
$$;

-- Ask for a later due date. The old date stays until a head agrees; someone who can already change the
-- date (they lead the committee, or made the task for themself) moves it straight away.
create function public.ask_more_time(p_work_item_id uuid,p_due_on date,p_note text,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.work_items; t public.tasks; actor public.term_memberships; payload jsonb; result jsonb; due date; note text:=nullif(btrim(p_note),'');
  today date:=(statement_timestamp() at time zone 'Asia/Manila')::date; r app_private.more_time_requests; person uuid; told integer:=0; who text;
begin
  select * into w from public.work_items where id=p_work_item_id and kind='task';
  if w.id is null or not public.can_access_work(w.id,'edit') then raise exception using errcode='42501',message='command_permission_denied'; end if;
  actor:=app_private.request_actor(w.term_id,true);
  -- Same lock order as the task commands: the term's dependency lock, then the task.
  perform app_private.dependency_lock(w.term_id);
  payload:=jsonb_build_array(p_work_item_id,p_due_on,note);
  result:=app_private.begin_work_command('ask_more_time',p_request_id,payload);
  if result is not null then return result; end if;
  select * into w from public.work_items where id=p_work_item_id for update;
  select * into t from public.tasks where work_item_id=w.id;
  due:=app_private.work_due_day(w);
  if w.archived_at is not null or t.workflow_state in ('done','cancelled','ready_for_review') or due is null then
    raise exception using errcode='55000',message='command_dependency_blocked'; end if;
  if p_due_on is null or p_due_on<=due or p_due_on<today or p_due_on>today+180 or length(note)>500 then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  if (w.owner_member_id=actor.member_id and w.created_by=auth.uid()) or app_private.task_manager(w) then
    perform app_private.task_move_due(w.id,p_due_on,coalesce(note,'Moved the due date'),p_request_id);
    update app_private.more_time_requests set state='replaced' where work_item_id=w.id and state='waiting';
    return jsonb_build_object('result','moved','due',to_char(p_due_on,'YYYY-MM-DD'));
  end if;
  if not app_private.task_participant(w.id) then raise exception using errcode='42501',message='command_permission_denied'; end if;
  if not exists(select 1 from app_private.task_deciders(w.id,actor.member_id)) then
    raise exception using errcode='55000',message='command_dependency_blocked'; end if;
  update app_private.more_time_requests set state='replaced' where work_item_id=w.id and state='waiting';
  insert into app_private.more_time_requests(term_id,work_item_id,requester_id,current_due,proposed_due,note)
    values(w.term_id,w.id,actor.id,due,p_due_on,note) returning * into r;
  who:=app_private.notification_member_name(actor.member_id);
  for person in select d.member_id from app_private.task_deciders(w.id,actor.member_id) d loop
    if app_private.notify_member(w.term_id,person,'task.more_time',r.id,who||' needs more time',
      case when w.classification='ordinary' then left(w.title,140) else 'A private task' end||': move it from '||to_char(due,'FMDD Mon')||' to '||to_char(p_due_on,'FMDD Mon')||'?',
      '/tasks/'||w.id,'time:'||r.id,true) then told:=told+1; end if;
  end loop;
  if told=0 then raise exception using errcode='55000',message='command_dependency_blocked'; end if;
  return app_private.finish_work_command(w,'ask_more_time',p_request_id,payload,
    jsonb_build_object('result','asked','id',r.id,'due',to_char(p_due_on,'YYYY-MM-DD')),'["more_time"]');
end;
$$;

-- A head (or PM) agrees or refuses. Agreeing moves the date through update_task as that head.
create function public.decide_more_time(p_id uuid,p_agree boolean,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r app_private.more_time_requests; w public.work_items; t public.tasks; actor public.term_memberships; payload jsonb; result jsonb;
  outcome text; who text;
begin
  select * into r from app_private.more_time_requests where id=p_id;
  if r.id is null or p_agree is null then raise exception using errcode='42501',message='command_permission_denied'; end if;
  actor:=app_private.request_actor(r.term_id,true);
  perform app_private.dependency_lock(r.term_id);
  select * into w from public.work_items where id=r.work_item_id for update;
  if r.requester_id=actor.id or not app_private.task_manager(w) or not public.can_access_work(w.id,'edit') then
    raise exception using errcode='42501',message='command_permission_denied'; end if;
  payload:=jsonb_build_array(p_id,p_agree);
  result:=app_private.begin_work_command('decide_more_time',p_request_id,payload);
  if result is not null then return result; end if;
  select * into r from app_private.more_time_requests where id=p_id for update;
  select * into t from public.tasks where work_item_id=w.id;
  if r.state<>'waiting' then return jsonb_build_object('result','changed','state',r.state,'workItemId',w.id); end if;
  if w.archived_at is not null or t.workflow_state in ('done','cancelled','ready_for_review') or app_private.work_due_day(w) is distinct from r.current_due
    or r.proposed_due<(statement_timestamp() at time zone 'Asia/Manila')::date then
    update app_private.more_time_requests set state='replaced' where id=r.id;
    return jsonb_build_object('result','changed','state','replaced','workItemId',w.id);
  end if;
  outcome:=case when p_agree then 'agreed' else 'refused' end;
  if p_agree then
    perform app_private.task_move_due(w.id,r.proposed_due,'Agreed to more time',p_request_id);
    select * into w from public.work_items where id=w.id;
  end if;
  update app_private.more_time_requests set state=outcome,decided_by=actor.id,decided_at=statement_timestamp() where id=r.id;
  who:=app_private.notification_member_name(actor.member_id);
  perform app_private.notify(r.requester_id,'task.time_'||outcome,r.id,
    case when p_agree then who||' agreed to more time' else who||' kept the old date' end,
    case when w.classification='ordinary' then left(w.title,140) else 'A private task' end
      ||case when p_agree then ': now due '||to_char(r.proposed_due,'FMDD Mon') else ': still due '||to_char(r.current_due,'FMDD Mon') end,
    '/tasks/'||w.id,'time:'||r.id||':'||outcome,false);
  return app_private.finish_work_command(w,'decide_more_time',p_request_id,payload,
    jsonb_build_object('result',outcome,'workItemId',w.id,'due',to_char(case when p_agree then r.proposed_due else r.current_due end,'YYYY-MM-DD')),'["more_time"]');
end;
$$;

-- Requests still waiting that the signed-in member may decide or made themself, for the app.
create function public.read_more_time_requests(p_term_id uuid,p_work_item_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor public.term_memberships;
begin
  actor:=app_private.request_actor(p_term_id,false);
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'workItemId',x.work_item_id,'title',x.title,'requester',app_private.member_name(x.requester_id),
      'currentDue',to_char(x.current_due,'YYYY-MM-DD'),'proposedDue',to_char(x.proposed_due,'YYYY-MM-DD'),'note',x.note,
      'mine',x.requester_id=actor.id,'canDecide',x.manager and x.requester_id<>actor.id,'createdAt',x.created_at) order by x.created_at,x.id)
    from (select r.*,w.title,app_private.task_manager(w) manager from app_private.more_time_requests r join public.work_items w on w.id=r.work_item_id
      where r.term_id=p_term_id and r.state='waiting' and w.archived_at is null and (p_work_item_id is null or r.work_item_id=p_work_item_id)
        and public.can_access_work(w.id,'detail') order by r.created_at,r.id limit 100) x
    where x.manager or x.requester_id=actor.id),'[]'::jsonb);
end;
$$;

-- ---------- Stuck ----------

-- Marks the task blocked with the reason, as the member, and tells the head (or the PMs).
create function app_private.telegram_stuck(p_membership uuid,p_task uuid,p_reason text,p_request uuid) returns void
language plpgsql security definer set search_path='' as $$
declare w public.work_items; person uuid; me uuid; reason text:=left(btrim(regexp_replace(coalesce(p_reason,''),'[[:cntrl:]]+',' ','g')),500);
begin
  perform app_private.telegram_as_member(p_membership);
  select member_id into me from public.term_memberships where id=p_membership;
  select * into w from public.work_items where id=p_task and kind='task';
  if w.id is null then raise exception using errcode='42501',message='command_permission_denied'; end if;
  if reason='' then raise exception using errcode='22023',message='command_validation_failed'; end if;
  perform public.transition_task(p_task,jsonb_build_object('state','blocked','reason',reason),w.version,p_request);
  perform app_private.quiet_work_event('transition_task',p_request,'transition_task_stuck');
  for person in select d.member_id from app_private.task_deciders(p_task,me) d loop
    perform app_private.notify_member(w.term_id,person,'task.stuck',w.id,app_private.notification_member_name(me)||' is stuck',
      case when w.classification='ordinary' then left(w.title,120)||': '||left(reason,110) else 'A private task' end,
      '/tasks/'||w.id,'stuck:'||p_request,true);
  end loop;
end;
$$;

-- Done also works on a stuck task: it is unblocked first, then finished.
create or replace function app_private.telegram_complete_task(p_membership uuid,p_task uuid,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.work_items; t public.tasks; note text:='Marked done from Telegram'; current_version integer; unblock uuid:=md5(p_request::text||':unblock')::uuid;
begin
  perform app_private.telegram_as_member(p_membership);
  select * into w from public.work_items where id=p_task and kind='task';
  select * into t from public.tasks where work_item_id=p_task;
  if w.id is null or t.work_item_id is null then raise exception using errcode='42501',message='command_permission_denied'; end if;
  current_version:=w.version;
  if t.workflow_state='blocked' then
    current_version:=(public.transition_task(p_task,jsonb_build_object('state','in_progress','reason',note),current_version,unblock)->>'version')::integer;
    perform app_private.quiet_work_event('transition_task',unblock,'transition_task_unblocked');
  end if;
  return public.transition_task(p_task,jsonb_build_object('state',case when t.task_type='review_required' then 'ready_for_review'
    else 'done' end,'reason',note,'evidence',note),current_version,p_request);
end;
$$;

-- ---------- Message items ----------

create or replace function app_private.telegram_work_item(p_link app_private.telegram_links,w public.work_items,p_today date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare due date:=coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date); item jsonb; committee text; state text;
begin
  if w.classification='ordinary' and w.lead_unit_id is not null then
    select left(u.name,60) into committee from public.org_units u where u.id=w.lead_unit_id and u.archived_at is null;
  end if;
  item:=jsonb_build_object('kind',w.kind,'title',case when w.classification='ordinary' then left(w.title,120) end,
    'when',app_private.telegram_due_label(due,p_today),'path',w.kind||'s/'||w.id,
    'snooze',app_private.telegram_mint(p_link,'snooze',w.kind,w.id,null));
  if w.kind='task' then
    item:=item||jsonb_build_object('done',app_private.telegram_mint(p_link,'done','task',w.id,null));
    select t.workflow_state into state from public.tasks t where t.work_item_id=w.id;
    if due is not null and state in ('todo','in_progress','blocked') then
      item:=item||jsonb_build_object('more',app_private.telegram_mint(p_link,'more','task',w.id,null)); end if;
    if state in ('todo','in_progress') then
      item:=item||jsonb_build_object('stuck',app_private.telegram_mint(p_link,'stuck','task',w.id,null)); end if;
  end if;
  if committee is not null then item:=item||jsonb_build_object('committee',committee); end if;
  if due is not null then item:=item||jsonb_build_object('due',to_char(due,'YYYY-MM-DD')); end if;
  return item;
end;
$$;

-- Extra lines (and Agree / Keep the date buttons) for "needs more time" and "is stuck" alerts.
create function app_private.telegram_ask_detail(p_link app_private.telegram_links,n public.notifications) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r app_private.more_time_requests; w public.work_items; t public.tasks; out jsonb:='{}'; open boolean;
begin
  if n.kind='task.stuck' then
    select * into w from public.work_items where id=n.target_id;
  else
    select * into r from app_private.more_time_requests where id=n.target_id;
    select * into w from public.work_items where id=r.work_item_id;
  end if;
  if w.id is null then return out; end if;
  open:=w.classification='ordinary';
  if open then
    out:=jsonb_strip_nulls(jsonb_build_object('title',app_private.notification_text(w.title,120),
      'committee',app_private.notification_text(app_private.notification_unit_name(w.lead_unit_id),60)));
  else
    out:=jsonb_build_object('title','Private task');
  end if;
  if n.kind='task.stuck' then
    select * into t from public.tasks where work_item_id=w.id;
    if open and t.blocked_reason is not null then out:=out||jsonb_build_object('excerpt',app_private.notification_text(t.blocked_reason,200)); end if;
  elsif n.kind='task.more_time' then
    out:=out||jsonb_build_object('excerpt',app_private.notification_text('From '||to_char(r.current_due,'Dy, Mon FMDD')||' to '||to_char(r.proposed_due,'Dy, Mon FMDD')||'.'
      ||case when open and r.note is not null then ' '||r.note else '' end,200));
    if r.state='waiting' then
      out:=out||jsonb_build_object('agree',app_private.telegram_mint(p_link,'agree','more_time',r.id,null),
        'refuse',app_private.telegram_mint(p_link,'refuse','more_time',r.id,null));
    end if;
  else
    out:=out||jsonb_build_object('due',to_char(app_private.work_due_day(w),'YYYY-MM-DD'));
  end if;
  return out;
end;
$$;

create or replace function public.telegram_job_items(p_id uuid,p_lease uuid) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare job app_private.telegram_jobs; link app_private.telegram_links; w public.work_items; r record; items jsonb := '[]';
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date; n public.notifications; detail jsonb;
  claims text; seen text[] := '{}'; item jsonb; as_member boolean := false; seen_key text;
begin
  select * into job from app_private.telegram_jobs where id = p_id and state = 'sending' and lease = p_lease
    and lease_until > statement_timestamp();
  if not found then return items; end if;
  select * into link from app_private.telegram_links where membership_id = job.membership_id and generation = job.generation
    and state = 'linked';
  if not found then return items; end if;
  claims := current_setting('request.jwt.claims', true);
  begin
    perform app_private.telegram_as_member(job.membership_id);
    as_member := true;
  exception when others then as_member := false;
  end;

  for r in select distinct on (x.id) x.id, o.event_type, nt.id notification_id from app_private.telegram_job_items i
      join public.notifications nt on nt.id = i.notification_id
      join public.work_items x on x.id = nt.target_id and x.kind = nt.target_kind
      left join public.outbox_jobs o on o.id = nt.job_id
    where i.job_id = job.id and app_private.notification_pending(x) and app_private.notification_assignee(x) = job.membership_id
    order by x.id, nt.created_at desc limit 5
  loop
    select * into w from public.work_items where id = r.id;
    item := app_private.telegram_work_item(link, w, today) || jsonb_build_object('reason', app_private.telegram_reason(r.event_type));
    if as_member and r.event_type in ('add_comment', 'comment_mentions') then
      begin
        select * into n from public.notifications where id = r.notification_id;
        detail := app_private.notification_detail(n, app_private.notification_row(n));
        if detail is not null then
          item := item || jsonb_build_object('reason', case when detail->>'event' = 'mention' then 'mention' else 'comment' end)
            || jsonb_strip_nulls(jsonb_build_object('excerpt', detail->'excerpt', 'who', detail->'who'));
        end if;
      exception when others then null;
      end;
    end if;
    seen := seen || (item->>'path');
    items := items || jsonb_build_array(item);
  end loop;

  if as_member and jsonb_array_length(items) < 5 then
    begin
      for n in select x.* from app_private.telegram_job_items i join public.notifications x on x.id = i.notification_id
          where i.job_id = job.id order by x.created_at desc, x.id loop
        exit when jsonb_array_length(items) >= 5;
        detail := app_private.notification_detail(n, app_private.notification_row(n));
        if detail is null then continue; end if;
        -- An ask is its own thing to answer, even when another alert is about the same task.
        seen_key := case when n.kind in ('task.more_time', 'task.stuck') then n.kind || ':' || n.target_id else detail->>'path' end;
        if seen_key = any(seen) then continue; end if;
        seen := seen || seen_key;
        if n.kind in ('task.more_time', 'task.stuck', 'task.time_agreed', 'task.time_refused') then
          detail := detail || app_private.telegram_ask_detail(link, n);
        end if;
        items := items || jsonb_build_array(jsonb_build_object('kind', 'update') || detail);
      end loop;
    exception when others then
      raise warning using message = 'telegram_update_items_failed', detail = sqlstate;
    end;
  end if;

  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  return items;
end;
$$;

-- ---------- /add ----------

-- People the signed-in member may give a task to, with the committee it would be filed under.
create function app_private.telegram_people(p_term uuid,p_search text,p_limit integer)
returns table(member_id uuid,name text,unit_id uuid,unit_name text)
language plpgsql stable security definer set search_path='' as $$
declare me uuid; everyone boolean:=app_private.full_admin(p_term); words text[];
begin
  select tm.member_id into me from public.term_memberships tm where tm.id=public.current_term_membership(p_term);
  if me is null or not coalesce(public.has_capability(p_term,'directory.read'),false) then return; end if;
  words:=regexp_split_to_array(lower(btrim(coalesce(p_search,''))),'\s+');
  return query
    with units as materialized (select u.id,u.name from public.org_units u where u.term_id=p_term and u.archived_at is null
        and (everyone or coalesce(public.has_capability(p_term,'committee.manage',u.id),false))),
    people as (select distinct on (m.id) m.id,m.display_name,u.id uid,u.name uname
      from units u join public.unit_memberships um on um.unit_id=u.id and um.status='active'
        and um.effective_from<=statement_timestamp() and um.effective_to>statement_timestamp()
      join public.term_memberships tm on tm.id=um.term_membership_id and tm.term_id=p_term and tm.status='active'
        and tm.joined_at<=statement_timestamp() and tm.ends_at>statement_timestamp()
      join public.members m on m.id=tm.member_id and m.account_state='active'
      where m.id<>me and not exists(select 1 from unnest(words) word where strpos(lower(m.display_name),word)=0)
      order by m.id,u.name)
    select p.id,left(p.display_name,60),p.uid,left(p.uname,60) from people p order by p.display_name,p.id limit least(greatest(p_limit,1),10);
end;
$$;

create function app_private.telegram_draft_card(p_link app_private.telegram_links,d app_private.telegram_drafts,p_term uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  -- A newer card replaces the older one, so an old "For you" card cannot save what the new card says.
  update app_private.telegram_action_tokens set used_at=statement_timestamp(),result='draft'
    where membership_id=p_link.membership_id and target_kind='draft' and target_id=d.id and used_at is null;
  return jsonb_strip_nulls(jsonb_build_object('result','draft','title',d.title,'due',to_char(d.due_on,'YYYY-MM-DD'),
    'who',app_private.notification_member_name(d.assignee_id),'committee',app_private.notification_unit_name(d.unit_id),
    'add',app_private.telegram_mint(p_link,'add_save','draft',d.id,null),
    'cancel',app_private.telegram_mint(p_link,'add_cancel','draft',d.id,null),
    'other',case when exists(select 1 from app_private.telegram_people(p_term,null,1)) then app_private.telegram_mint(p_link,'add_other','draft',d.id,null) end));
end;
$$;

create function app_private.telegram_people_card(p_link app_private.telegram_links,d app_private.telegram_drafts,p_term uuid,p_search text) returns jsonb
language sql security definer set search_path='' as $$
  select jsonb_build_object('result','people','title',d.title,'search',p_search,'people',coalesce((select jsonb_agg(jsonb_build_object('name',x.name,'committee',x.unit_name,
    'token',app_private.telegram_mint(p_link,'add_person','draft',d.id,null,jsonb_build_object('member',x.member_id,'unit',x.unit_id))) order by x.name,x.member_id)
    from app_private.telegram_people(p_term,p_search,8) x),'[]'::jsonb))
$$;

-- Saves the confirmed draft with create_task, as the member.
create function app_private.telegram_save_draft(p_membership uuid,p_term uuid,p_draft uuid,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d app_private.telegram_drafts; me uuid; saved jsonb;
begin
  delete from app_private.telegram_drafts where membership_id=p_membership and id=p_draft and kind='add' and title is not null
    and expires_at>statement_timestamp() returning * into d;
  if d.id is null then return jsonb_build_object('result','gone'); end if;
  select member_id into me from public.term_memberships where id=p_membership;
  saved:=public.create_task(p_term,jsonb_build_object('title',d.title,'summary','','body','','leadUnitId',d.unit_id,'dueOn',to_char(d.due_on,'YYYY-MM-DD'),
    'assigneeId',coalesce(d.assignee_id,me),'assignedUnitId',d.unit_id,'collaborators','[]'::jsonb,'checklist','[]'::jsonb,
    'taskType','ordinary','classification','ordinary'),p_request);
  if d.assignee_id is null then perform app_private.quiet_work_event('create_task',p_request,'create_task_self'); end if;
  return jsonb_strip_nulls(jsonb_build_object('result','added','title',d.title,'who',app_private.notification_member_name(d.assignee_id),
    'due',to_char(d.due_on,'YYYY-MM-DD'),'path','tasks/'||(saved->>'workItemId')));
end;
$$;

-- ---------- Button presses ----------

create or replace function public.telegram_action(p_token_hash text,p_chat_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tok app_private.telegram_action_tokens; link app_private.telegram_links; title text; outcome text; extra jsonb:='{}';
  saved_sub text:=current_setting('request.jwt.claim.sub',true); saved_role text:=current_setting('request.jwt.claim.role',true);
  saved_claims text:=current_setting('request.jwt.claims',true);
  term uuid; w public.work_items; d app_private.telegram_drafts; today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' or p_chat_hash is null or p_chat_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('result','invalid');
  end if;
  select * into tok from app_private.telegram_action_tokens where token_hash=p_token_hash for update;
  if not found then return jsonb_build_object('result','invalid'); end if;
  select * into link from app_private.telegram_links where membership_id=tok.membership_id for share;
  if link.state is distinct from 'linked' or link.chat_hash is distinct from p_chat_hash or link.generation is distinct from tok.generation
    or not app_private.telegram_member_live(link.membership_id,link.subject_id) then
    return jsonb_build_object('result','denied');
  end if;
  if tok.used_at is not null then return jsonb_build_object('result',tok.result,'repeat',true); end if;
  if tok.expires_at<=statement_timestamp() then return jsonb_build_object('result','expired'); end if;
  if tok.target_kind='more_time' then
    select x.* into w from app_private.more_time_requests r join public.work_items x on x.id=r.work_item_id where r.id=tok.target_id;
  elsif tok.target_kind<>'draft' then
    select * into w from public.work_items where id=tok.target_id;
  end if;
  title:=case when w.classification='ordinary' then left(w.title,120) end;
  select tm.term_id into term from public.term_memberships tm where tm.id=tok.membership_id;
  begin
    if tok.action='snooze' then
      insert into app_private.telegram_snoozes(membership_id,target_id,snoozed_until)
        values(tok.membership_id,tok.target_id,statement_timestamp()+interval '1 day')
        on conflict(membership_id,target_id) do update set snoozed_until=excluded.snoozed_until;
      outcome:='snoozed';
    elsif tok.action='done' then
      perform app_private.telegram_complete_task(tok.membership_id,tok.target_id,tok.id);
      outcome:='done';
    elsif tok.action='ack' then
      perform app_private.telegram_ack_announcement(tok.membership_id,tok.target_id,tok.material_id,tok.id);
      outcome:='acknowledged';
    else
      perform app_private.telegram_as_member(tok.membership_id);
      case tok.action
      when 'more' then
        if app_private.work_due_day(w) is null or w.archived_at is not null or not public.can_access_work(w.id,'edit')
          or not exists(select 1 from public.tasks t where t.work_item_id=w.id and t.workflow_state in ('todo','in_progress','blocked')) then
          raise exception using errcode='55000',message='command_dependency_blocked'; end if;
        outcome:='choose_time';
        extra:=jsonb_build_object('due',to_char(app_private.work_due_day(w),'YYYY-MM-DD'),'choices',(select jsonb_agg(jsonb_build_object('days',days,
            'due',to_char(greatest(app_private.work_due_day(w),today)+days,'YYYY-MM-DD'),
            'token',app_private.telegram_mint(link,'ask_time','task',w.id,null,jsonb_build_object('due',to_char(greatest(app_private.work_due_day(w),today)+days,'YYYY-MM-DD')))) order by days)
          from unnest(array[1,3,7]) days));
      when 'ask_time' then
        extra:=public.ask_more_time(w.id,(tok.detail->>'due')::date,null,tok.id);
        outcome:=extra->>'result';
      when 'agree','refuse' then
        extra:=public.decide_more_time(tok.target_id,tok.action='agree',tok.id)-'workItemId';
        outcome:=extra->>'result';
      when 'stuck' then
        if w.archived_at is not null or not public.can_access_work(w.id,'edit')
          or not exists(select 1 from public.tasks t where t.work_item_id=w.id and t.workflow_state in ('todo','in_progress','blocked')) then
          raise exception using errcode='55000',message='command_dependency_blocked'; end if;
        insert into app_private.telegram_drafts(membership_id,kind,waiting,target_id,expires_at)
          values(tok.membership_id,'stuck','reason',w.id,statement_timestamp()+interval '1 hour')
          on conflict(membership_id) do update set id=gen_random_uuid(),kind='stuck',waiting='reason',target_id=excluded.target_id,title=null,due_on=null,
            assignee_id=null,unit_id=null,expires_at=excluded.expires_at;
        outcome:='ask_reason';
        extra:=jsonb_build_object('reasons',(select jsonb_agg(jsonb_build_object('text',reason,
            'token',app_private.telegram_mint(link,'stuck_reason','task',w.id,null,jsonb_build_object('reason',reason))) order by n)
          from unnest(array['Waiting for someone else','Missing information','Not enough time']) with ordinality x(reason,n)));
      when 'stuck_reason' then
        perform app_private.telegram_stuck(tok.membership_id,w.id,tok.detail->>'reason',tok.id);
        delete from app_private.telegram_drafts where membership_id=tok.membership_id and kind='stuck' and target_id=w.id;
        outcome:='stuck';
      when 'add_save' then
        extra:=app_private.telegram_save_draft(tok.membership_id,term,tok.target_id,tok.id);
        outcome:=extra->>'result';
      when 'add_cancel' then
        delete from app_private.telegram_drafts where membership_id=tok.membership_id and id=tok.target_id;
        outcome:='cancelled';
      when 'add_other' then
        update app_private.telegram_drafts set waiting='person' where membership_id=tok.membership_id and id=tok.target_id and expires_at>statement_timestamp()
          returning * into d;
        extra:=case when d.id is null then jsonb_build_object('result','gone') else app_private.telegram_people_card(link,d,term,null) end;
        outcome:=extra->>'result';
      when 'add_person' then
        update app_private.telegram_drafts set waiting=null,assignee_id=(tok.detail->>'member')::uuid,unit_id=(tok.detail->>'unit')::uuid
          where membership_id=tok.membership_id and id=tok.target_id and expires_at>statement_timestamp() returning * into d;
        extra:=case when d.id is null then jsonb_build_object('result','gone') else app_private.telegram_draft_card(link,d,term) end;
        outcome:=extra->>'result';
      end case;
    end if;
  exception when others then
    -- Rolled back to the block start, including the member claims. Nothing changed.
    perform set_config('request.jwt.claim.sub',coalesce(saved_sub,''),true);
    perform set_config('request.jwt.claim.role',coalesce(saved_role,''),true);
    perform set_config('request.jwt.claims',coalesce(saved_claims,''),true);
    return jsonb_build_object('result','failed','title',title);
  end;
  perform set_config('request.jwt.claim.sub',coalesce(saved_sub,''),true);
  perform set_config('request.jwt.claim.role',coalesce(saved_role,''),true);
  perform set_config('request.jwt.claims',coalesce(saved_claims,''),true);
  update app_private.telegram_action_tokens set used_at=statement_timestamp(),result=outcome where token_hash=tok.token_hash;
  if tok.action in ('done','ack') then
    -- Done or acknowledged settles the item, so its other buttons stop working.
    update app_private.telegram_action_tokens set used_at=statement_timestamp(),result=outcome
      where membership_id=tok.membership_id and target_id=tok.target_id and used_at is null;
  elsif outcome in ('asked','moved','stuck','agreed','refused','changed','added','cancelled') then
    -- The question is answered: its other choices stop working (the task's own Done and Snooze stay).
    update app_private.telegram_action_tokens set used_at=statement_timestamp(),result=outcome
      where membership_id=tok.membership_id and target_id=tok.target_id and used_at is null
        and action in ('ask_time','stuck_reason','agree','refuse','add_save','add_cancel','add_other','add_person')
        and (tok.action not in ('ask_time','stuck_reason') or action=tok.action);
  end if;
  return jsonb_strip_nulls(jsonb_build_object('title',title)||extra||jsonb_build_object('result',outcome));
end;
$$;

-- ---------- Typed messages ----------

-- Things waiting for this member's OK (task reviews, assigned approvals, more-time requests). Runs as the member.
create function app_private.telegram_ok_count(p_term uuid,p_membership uuid) returns integer
language sql stable security definer set search_path='' as $$
  select (select count(*) from public.tasks t join public.work_items w on w.id=t.work_item_id
      where t.term_id=p_term and t.workflow_state='ready_for_review' and w.archived_at is null and app_private.task_reviewer(w))::integer
    +(select count(*) from public.approval_assignments a where a.term_id=p_term and a.reviewer_id=p_membership and a.expires_at>statement_timestamp()
      and not exists(select 1 from public.approval_decisions x where x.assignment_id=a.id))::integer
    +(select count(*) from app_private.more_time_requests r join public.work_items w on w.id=r.work_item_id
      where r.term_id=p_term and r.state='waiting' and r.requester_id<>p_membership and w.archived_at is null and app_private.task_manager(w))::integer
$$;

create function app_private.telegram_list(p_link app_private.telegram_links,p_term uuid,p_person uuid,p_until date,p_today date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.work_items; items jsonb:='[]'; total integer;
begin
  select count(*) into total from public.work_items x where x.term_id=p_term and x.owner_member_id=p_person and x.kind in ('task','deliverable')
    and app_private.notification_pending(x) and app_private.work_due_day(x)<=p_until;
  for w in select x.* from public.work_items x where x.term_id=p_term and x.owner_member_id=p_person and x.kind in ('task','deliverable')
      and app_private.notification_pending(x) and app_private.work_due_day(x)<=p_until
    order by app_private.work_due_day(x),x.due_at nulls last,x.id limit 5
  loop
    items:=items||jsonb_build_array(app_private.telegram_work_item(p_link,w,p_today));
  end loop;
  return jsonb_build_object('items',items,'total',total);
end;
$$;

-- Called by telegram-webhook for a typed command or plain text in a private chat. p_title and p_due are the
-- webhook's reading of the text as a task; nothing is saved as a task here.
create function public.telegram_command(p_chat_hash text,p_command text,p_text text default null,p_title text default null,p_due date default null) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare link app_private.telegram_links; term uuid; person uuid; d app_private.telegram_drafts; out jsonb;
  today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
  saved_sub text:=current_setting('request.jwt.claim.sub',true); saved_role text:=current_setting('request.jwt.claim.role',true);
  saved_claims text:=current_setting('request.jwt.claims',true);
begin
  if p_chat_hash is null or p_chat_hash !~ '^[a-f0-9]{64}$' or p_command is null or p_command not in ('today','week','links','add','cancel','text') then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  select * into link from app_private.telegram_links where chat_hash=p_chat_hash and state='linked' for share;
  if link.membership_id is null or not app_private.telegram_member_live(link.membership_id,link.subject_id) then
    return jsonb_build_object('result','not_connected'); end if;
  select tm.term_id,tm.member_id into term,person from public.term_memberships tm where tm.id=link.membership_id;
  begin
    perform app_private.telegram_as_member(link.membership_id);
    delete from app_private.telegram_drafts where expires_at<=statement_timestamp();
    if p_command in ('today','week') then
      out:=jsonb_build_object('result',p_command,'ok',app_private.telegram_ok_count(term,link.membership_id))
        ||app_private.telegram_list(link,term,person,today+case when p_command='today' then 1 else 7 end,today);
    elsif p_command='links' then
      out:=jsonb_build_object('result','links','units',coalesce((select jsonb_agg(jsonb_build_object('name',u->>'name','total',u->'total',
          'links',(select coalesce(jsonb_agg(jsonb_build_object('title',l->>'title','url',l->>'url')),'[]'::jsonb) from jsonb_array_elements(u->'links') l)))
        from jsonb_array_elements(public.read_my_committee_links(term,8)->'units') u),'[]'::jsonb));
    elsif p_command='cancel' then
      delete from app_private.telegram_drafts where membership_id=link.membership_id returning * into d;
      out:=jsonb_build_object('result',case when d.id is null then 'none' else 'cancelled' end);
    else
      select * into d from app_private.telegram_drafts where membership_id=link.membership_id for update;
      if p_command='add' or d.waiting='title' then
        insert into app_private.telegram_drafts(membership_id,kind,waiting,title,due_on,expires_at)
          values(link.membership_id,'add',case when p_title is null then 'title' end,left(btrim(p_title),200),p_due,statement_timestamp()+interval '1 day')
          on conflict(membership_id) do update set id=gen_random_uuid(),kind='add',waiting=excluded.waiting,target_id=null,title=excluded.title,
            due_on=excluded.due_on,assignee_id=null,unit_id=null,expires_at=excluded.expires_at
          returning * into d;
        out:=case when d.title is null then jsonb_build_object('result','ask_title') else app_private.telegram_draft_card(link,d,term) end;
      elsif d.waiting='person' then
        out:=app_private.telegram_people_card(link,d,term,left(p_text,60));
      elsif d.waiting='reason' then
        perform app_private.telegram_stuck(link.membership_id,d.target_id,p_text,d.id);
        delete from app_private.telegram_drafts where membership_id=link.membership_id;
        out:=jsonb_build_object('result','stuck','title',(select case when w.classification='ordinary' then left(w.title,120) end from public.work_items w where w.id=d.target_id));
      else
        out:=jsonb_build_object('result','none');
      end if;
    end if;
  exception when others then
    out:=jsonb_build_object('result','failed');
  end;
  perform set_config('request.jwt.claim.sub',coalesce(saved_sub,''),true);
  perform set_config('request.jwt.claim.role',coalesce(saved_role,''),true);
  perform set_config('request.jwt.claims',coalesce(saved_claims,''),true);
  return jsonb_strip_nulls(out);
end;
$$;

-- ---------- Monday summary ----------

-- Counts for the committees this person leads, or for every committee when they are a PM. Null when they
-- lead nothing, muted alerts, or have nothing to act on.
create function app_private.telegram_week_summary(p_link app_private.telegram_links,p_today date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare term uuid; everyone boolean; units uuid[]; names text; out jsonb; due integer; late integer; unassigned integer; ok integer; late_title text;
  saved_sub text:=current_setting('request.jwt.claim.sub',true); saved_role text:=current_setting('request.jwt.claim.role',true);
  saved_claims text:=current_setting('request.jwt.claims',true);
begin
  if exists(select 1 from public.notification_preferences np where np.membership_id=p_link.membership_id and np.mode='mute') then return null; end if;
  select tm.term_id into term from public.term_memberships tm where tm.id=p_link.membership_id;
  begin
    perform app_private.telegram_as_member(p_link.membership_id);
    everyone:=app_private.full_admin(term);
    select array_agg(u.id),string_agg(u.name,' and ' order by u.name) into units,names from public.org_units u
      where u.term_id=term and u.archived_at is null and (everyone or coalesce(public.has_capability(term,'committee.manage',u.id),false));
    if units is not null then
      with open_tasks as (select w.*,t.assignee_id from public.tasks t join public.work_items w on w.id=t.work_item_id
          where t.term_id=term and w.archived_at is null and t.workflow_state not in ('done','cancelled')
            and (w.lead_unit_id=any(units) or t.assigned_unit_id=any(units)) and public.can_access_work(w.id,'detail')),
        dated as (select x.*,coalesce(x.due_on,(x.due_at at time zone 'Asia/Manila')::date) as due_day from open_tasks x)
      select count(*) filter(where due_day between p_today and p_today+7-extract(isodow from p_today)::integer),count(*) filter(where due_day<p_today),
        count(*) filter(where assignee_id is null or not exists(select 1 from public.term_memberships tm where tm.member_id=dated.assignee_id
          and tm.term_id=term and tm.status='active' and tm.ends_at>statement_timestamp())),
        min(case when due_day<p_today then case when classification='ordinary' then left(title,120) else '' end end)
        into due,late,unassigned,late_title from dated;
      ok:=app_private.telegram_ok_count(term,p_link.membership_id);
      if due+late+unassigned+ok>0 then
        out:=jsonb_strip_nulls(jsonb_build_object('scope',case when everyone then 'all' else 'committee' end,'name',case when not everyone then left(names,100) end,
          'due',due,'late',late,'unassigned',unassigned,'ok',ok,'lateTitle',case when late=1 then nullif(late_title,'') end));
      end if;
    end if;
  exception when others then
    out:=null;
    raise warning using message='telegram_week_summary_failed',detail=sqlstate;
  end;
  perform set_config('request.jwt.claim.sub',coalesce(saved_sub,''),true);
  perform set_config('request.jwt.claim.role',coalesce(saved_role,''),true);
  perform set_config('request.jwt.claims',coalesce(saved_claims,''),true);
  return out;
end;
$$;

create function app_private.telegram_weekly_next(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare job app_private.telegram_weekly_jobs; link app_private.telegram_links; summary jsonb; checked integer:=0; local_at timestamp:=p_now at time zone 'Asia/Manila';
begin
  if not pg_try_advisory_xact_lock(hashtextextended('telegram-weekly',0)) then return null; end if;
  update app_private.telegram_weekly_jobs set state='uncertain',lease=null,lease_until=null,updated_at=statement_timestamp()
    where id in(select id from app_private.telegram_weekly_jobs where state='sending' and lease_until<=statement_timestamp()
      order by lease_until limit 24 for update skip locked);
  delete from app_private.telegram_drafts where expires_at<=statement_timestamp();
  if extract(isodow from local_at)<>1 or local_at::time<time '08:00' or local_at::time>=time '12:00' then return null; end if;
  while checked<20 loop
    checked:=checked+1;
    select * into job from app_private.telegram_weekly_jobs where state='waiting' and run_at<=p_now and week_start=local_at::date
      order by run_at,id limit 1 for update skip locked;
    if found then
      select * into link from app_private.telegram_links where membership_id=job.membership_id for share;
    else
      select l.* into link from app_private.telegram_links l where l.state='linked'
          and not exists(select 1 from app_private.telegram_weekly_jobs d where d.membership_id=l.membership_id and d.week_start=local_at::date)
          and app_private.telegram_member_live(l.membership_id,l.subject_id)
        order by l.membership_id limit 1;
      if not found then return null; end if;
      insert into app_private.telegram_weekly_jobs(membership_id,generation,week_start) values(link.membership_id,link.generation,local_at::date) returning * into job;
    end if;
    summary:=null;
    if link.state='linked' and link.generation=job.generation and app_private.telegram_member_live(link.membership_id,link.subject_id) then
      summary:=app_private.telegram_week_summary(link,local_at::date);
    end if;
    if summary is null then
      update app_private.telegram_weekly_jobs set state='skipped',updated_at=statement_timestamp() where id=job.id;
      continue;
    end if;
    update app_private.telegram_weekly_jobs set state='sending',lease=gen_random_uuid(),lease_until=statement_timestamp()+interval '60 seconds',
      attempts=attempts+1,updated_at=statement_timestamp() where id=job.id returning * into job;
    return jsonb_build_object('id',job.id,'lease',job.lease,'chatHash',link.chat_hash,'sealedChat',link.sealed_chat,'summary',summary);
  end loop;
  return jsonb_build_object('skipped',true);
end;
$$;

create function public.telegram_weekly(p_action text,p_id uuid default null,p_lease uuid default null,p_outcome text default null,p_delay integer default null) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare job app_private.telegram_weekly_jobs; outcome text;
begin
  if p_action='prepare' then return app_private.telegram_weekly_next(statement_timestamp()); end if;
  if p_action is distinct from 'finish' or p_outcome is null or p_outcome not in ('sent','retry','relink','failed','uncertain')
    or (p_outcome='retry' and (p_delay is null or p_delay not between 1 and 3600)) then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  select * into job from app_private.telegram_weekly_jobs where id=p_id and state='sending' and lease=p_lease and lease_until>statement_timestamp() for update;
  if not found then return jsonb_build_object('recorded',false); end if;
  outcome:=case when p_outcome='retry' then case when job.attempts>=4 then 'failed' else 'waiting' end else p_outcome end;
  update app_private.telegram_weekly_jobs set state=outcome,lease=null,lease_until=null,updated_at=statement_timestamp(),
    run_at=case when outcome='waiting' then statement_timestamp()+greatest(p_delay,30*2^(job.attempts-1))*interval '1 second' else run_at end where id=job.id;
  if outcome='relink' then
    update app_private.telegram_links set state='relink',generation=gen_random_uuid(),chat_hash=null,sealed_chat=null
      where membership_id=job.membership_id and generation=job.generation;
  end if;
  return jsonb_build_object('recorded',true);
end;
$$;

-- ---------- Grants ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where (p.pronamespace='app_private'::regnamespace and p.proname in ('telegram_mint','work_due_day',
      'task_deciders','quiet_work_event','task_move_due','telegram_stuck','telegram_complete_task','telegram_work_item','telegram_ask_detail','telegram_people',
      'telegram_draft_card','telegram_people_card','telegram_save_draft','telegram_ok_count','telegram_list','telegram_week_summary','telegram_weekly_next'))
    or (p.pronamespace='public'::regnamespace and p.proname in ('ask_more_time','decide_more_time','read_more_time_requests','telegram_command','telegram_weekly',
      'telegram_action','telegram_job_items'))
  loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f);
  end loop;
end $$;
grant execute on function public.ask_more_time(uuid,date,text,uuid),public.decide_more_time(uuid,boolean,uuid),
  public.read_more_time_requests(uuid,uuid) to authenticated;
grant execute on function public.telegram_command(text,text,text,text,date),public.telegram_weekly(text,uuid,uuid,text,integer),
  public.telegram_action(text,text),public.telegram_job_items(uuid,uuid) to service_role;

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
  ('more_time_requests','privacy','requester_id'),
  ('telegram_drafts','privacy','membership_id'),
  ('telegram_weekly_jobs','security','membership_id')
) definitions(source,category,member_column);
update app_private.disposition_sources set structure_hash=app_private.disposition_structure(source_key)
  where source_key='app_private.telegram_action_tokens';

commit;

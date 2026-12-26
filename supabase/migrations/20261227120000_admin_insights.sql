-- Dashboards for Reports: one read that returns counts for the charts.
-- Who sees what is decided here: admin.configure or roles.manage read every committee; committee.manage reads only
-- the committees that person manages; everyone else is refused. Besides counts it returns the people in the caller's own
-- scope (for workload), and the titles of ordinary tasks and of deliverables the caller may already open. Requests and
-- handovers are only counted. Reads existing records only: no new table, no new capture of what people do.
begin;

-- The usage chart and the "since" filter read the audit log by time.
create index if not exists audit_events_term_time on public.audit_events(term_id,occurred_at);

create function public.read_insights(p_term_id uuid,p_unit_id uuid default null,p_weeks integer default 8) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  everything boolean;
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
  this_week date := date_trunc('week',statement_timestamp() at time zone 'Asia/Manila')::date;
  first_week date;
  from_at timestamptz;
  event_on date;
  allowed uuid[];
  scope uuid[];
  result jsonb;
  usage jsonb;
begin
  perform app_private.request_actor(p_term_id);
  everything := public.has_capability(p_term_id,'admin.configure') or public.has_capability(p_term_id,'roles.manage');
  select coalesce(array_agg(u.id),'{}') into allowed from public.org_units u
    where u.term_id=p_term_id and u.archived_at is null
      and (everything or public.has_capability(p_term_id,'committee.manage',u.id));
  if (not everything and cardinality(allowed)=0) or (p_unit_id is not null and not p_unit_id=any(allowed)) then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  if p_weeks is null or p_weeks not between 1 and 52 then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  scope := case when p_unit_id is null then allowed else array[p_unit_id] end;
  first_week := this_week-7*(p_weeks-1);
  from_at := first_week::timestamp at time zone 'Asia/Manila';
  select t.event_date into event_on from public.terms t where t.id=p_term_id;

  with units as materialized(
    select u.id,u.code,u.name from public.org_units u where u.id=any(scope)
  ),work as materialized(
    -- Same rule as the weekly list: ordinary records of the committee that leads them, cancelled ones left out.
    select w.id,w.title,w.lead_unit_id unit_id,w.created_at,w.planned_start_on,t.assignee_id,t.assignee_name,t.workflow_state state,
      coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) due,
      t.workflow_state<>'done' is_open,
      t.workflow_state<>'done' and coalesce(w.due_at<statement_timestamp(),w.due_on<today,false) late
    from public.work_items w join public.tasks t on t.work_item_id=w.id
    where w.term_id=p_term_id and w.kind='task' and w.archived_at is null and w.classification='ordinary'
      and w.lead_unit_id=any(scope) and t.workflow_state<>'cancelled'
  ),finished as(
    -- The day a task was last marked done (later edits to a finished task do not move it).
    select (select min(r.recorded_at) from public.task_revisions r where r.work_item_id=k.id and r.state='done'
      and r.work_version>coalesce((select max(b.work_version) from public.task_revisions b where b.work_item_id=k.id and b.state<>'done'),0)) at
    from work k where k.state='done'
  ),outputs as materialized(
    select w.id,w.title,w.lead_unit_id unit_id,w.planned_start_on,d.workflow_state state,
      coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) due,
      d.workflow_state<>'accepted' and coalesce(w.due_at<statement_timestamp(),w.due_on<today,false) late
    from public.work_items w join public.deliverables d on d.work_item_id=w.id
    where w.term_id=p_term_id and w.kind='deliverable' and w.archived_at is null and w.lead_unit_id=any(scope)
      and d.workflow_state<>'cancelled' and public.can_access_work(w.id,'detail')
  ),dated as(
    select unit_id,due,late from work where is_open and due is not null
    union all select unit_id,due,late from outputs where state<>'accepted' and due is not null
  ),asks as materialized(
    -- Every ask sent to a committee in scope: help from another committee, a handover, or a general request.
    select a.receiver_unit_id unit_id,a.created_at asked_at,
      (select min(c.recorded_at) from public.agreement_confirmations c where c.agreement_id=a.id and c.side='receiver' and c.decision<>'propose') answered_at,
      a.state='proposed' pending
    from public.synergy_agreements a where a.term_id=p_term_id and a.receiver_unit_id=any(scope)
    union all
    select r.receiver_unit_id,r.recorded_at,
      (select min(d.recorded_at) from public.handoff_decisions d where d.handoff_id=r.handoff_id and d.revision=r.revision and d.action in('accept','decline','changes_requested')),
      h.state='proposed' and h.current_revision=r.revision
    from public.handoffs h join public.handoff_revisions r on r.handoff_id=h.id
      join public.work_items w on w.id=h.source_task_id and w.classification='ordinary' and w.archived_at is null
    where h.term_id=p_term_id and r.receiver_unit_id=any(scope)
    union all
    select q.receiving_unit_id,v.submitted_at,
      (select min(d.decided_at) from public.approval_decisions d where d.request_id=q.work_item_id and d.revision_id=v.id),
      q.request_state in('paused','in_review') and q.current_revision_id=v.id
    from public.requests q join public.request_types t on t.id=q.request_type_id and t.governed_kind='general'
      join public.request_revisions v on v.request_id=q.work_item_id and v.submitted_at is not null
      join public.work_items w on w.id=q.work_item_id and w.archived_at is null
    where q.term_id=p_term_id and q.receiving_unit_id=any(scope) and q.payload_classification='ordinary' and v.payload_classification='ordinary'
  ),answers as(
    select unit_id,count(*) filter(where answered_at>=from_at and answered_at<=asked_at+interval '3 days') quick,
      count(*) filter(where answered_at>=from_at and answered_at>asked_at+interval '3 days') slow,
      count(*) filter(where answered_at is null and pending) waiting,
      round((percentile_cont(0.5) within group(order by extract(epoch from answered_at-asked_at)/86400) filter(where answered_at>=from_at))::numeric,1) median_days
    from asks group by unit_id
  ),waiting as materialized(
    select 'task' kind,k.unit_id,coalesce((select min(r.recorded_at) from public.task_revisions r where r.work_item_id=k.id and r.state='ready_for_review'
      and r.work_version>coalesce((select max(b.work_version) from public.task_revisions b where b.work_item_id=k.id and b.state<>'ready_for_review'),0)),statement_timestamp()) since
    from work k where k.state='ready_for_review'
    union all
    select 'deliverable',o.unit_id,coalesce((select min(r.recorded_at) from public.deliverable_revisions r where r.work_item_id=o.id and r.workflow_state='submitted'
      and r.work_version>coalesce((select max(b.work_version) from public.deliverable_revisions b where b.work_item_id=o.id and b.workflow_state<>'submitted'),0)),statement_timestamp())
    from outputs o where o.state='submitted'
    union all
    select 'ask',unit_id,asked_at from asks where pending and answered_at is null
  ),roster as materialized(
    select distinct tm.id membership_id,m.id member_id,m.display_name,m.auth_user_id is not null and m.account_state='active' signed_in
    from public.term_memberships tm join public.members m on m.id=tm.member_id
    where tm.term_id=p_term_id and tm.membership_kind='core' and tm.status in('active','pending') and tm.ends_at>statement_timestamp()
      and m.account_state in('active','invited')
      and ((everything and p_unit_id is null) or exists(select 1 from public.unit_memberships d where d.term_membership_id=tm.id
        and d.unit_id=any(scope) and d.status='active' and d.effective_from<=statement_timestamp() and d.effective_to>statement_timestamp()))
  ),reachable as(
    select r.signed_in,exists(select 1 from app_private.telegram_links l where l.membership_id=r.membership_id and l.state='linked') telegram,
      app_private.member_reminders_on(r.membership_id) reminders from roster r
  ),loads as(
    select k.assignee_id,count(*) open,count(*) filter(where late) late from work k where is_open and assignee_id is not null group by 1
  ),people as(
    select coalesce(r.member_id,l.assignee_id) id,coalesce(r.display_name,(select m.display_name from public.members m where m.id=l.assignee_id)) name,
      coalesce(l.open,0) open,coalesce(l.late,0) late
    from roster r full join loads l on l.assignee_id=r.member_id
  ),look as(
    -- The open tasks worth asking about: late, stuck, nobody on it, or due within a week.
    select k.*,case when k.late then 'late' when k.state='blocked' then 'stuck' when k.assignee_id is null then 'unassigned' else 'soon' end reason
    from work k where k.is_open and (k.late or k.state='blocked' or k.assignee_id is null or k.due<today+7)
  )
  select jsonb_build_object(
    'asOf',statement_timestamp(),'today',today,'eventOn',event_on,'weeks',p_weeks,'since',first_week,'scope',case when everything then 'all' else 'committee' end,
    'units',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'code',u.code,'name',u.name) order by u.name,u.id) from public.org_units u where u.id=any(allowed)),'[]'),
    'committees',coalesce((select jsonb_agg(jsonb_build_object('unitId',x.id,'late',x.late,'open',x.open,'done',x.done,'stuck',x.stuck,'unassigned',x.unassigned,
        'undated',x.undated,'soon',x.soon,'start',x.start_on,'end',x.end_on) order by x.name,x.id)
      from (select u.id,u.name,count(k.id) filter(where k.late) late,count(k.id) filter(where k.is_open) open,count(k.id) filter(where k.state='done') done,
          count(k.id) filter(where k.state='blocked') stuck,count(k.id) filter(where k.is_open and k.assignee_id is null) unassigned,
          count(k.id) filter(where k.is_open and k.due is null) undated,count(k.id) filter(where k.is_open and not k.late and k.due<today+7) soon,
          min(coalesce(k.planned_start_on,k.due)) filter(where k.is_open and k.due is not null) start_on,max(k.due) filter(where k.is_open) end_on
        from units u left join work k on k.unit_id=u.id group by u.id,u.name) x),'[]'),
    'flow',(select jsonb_agg(jsonb_build_object('week',g.week::date,
        'added',(select count(*) from work k where k.created_at>=g.week::timestamp at time zone 'Asia/Manila' and k.created_at<(g.week+interval '7 days')::timestamp at time zone 'Asia/Manila'),
        'finished',(select count(*) from finished f where f.at>=g.week::timestamp at time zone 'Asia/Manila' and f.at<(g.week+interval '7 days')::timestamp at time zone 'Asia/Manila')) order by g.week)
      from generate_series(first_week::timestamp,this_week::timestamp,interval '7 days') g(week)),
    'due',coalesce((select jsonb_agg(jsonb_build_object('unitId',x.unit_id,'week',x.week,'n',x.n) order by x.week,x.unit_id)
      from (select unit_id,case when late then 'late' when event_on is not null and due>event_on then 'after' else date_trunc('week',due::timestamp)::date::text end week,count(*) n
        from dated group by 1,2) x),'[]'),
    'waiting',coalesce((select jsonb_agg(jsonb_build_object('kind',x.kind,'fresh',x.fresh,'week',x.week,'old',x.old,'oldestDays',x.oldest) order by x.kind)
      from (select kind,count(*) filter(where since>statement_timestamp()-interval '2 days') fresh,
          count(*) filter(where since<=statement_timestamp()-interval '2 days' and since>statement_timestamp()-interval '7 days') week,
          count(*) filter(where since<=statement_timestamp()-interval '7 days') old,
          floor(extract(epoch from statement_timestamp()-min(since))/86400)::integer oldest from waiting group by kind) x),'[]'),
    'answers',coalesce((select jsonb_agg(jsonb_build_object('unitId',unit_id,'quick',quick,'slow',slow,'waiting',waiting,'medianDays',median_days) order by unit_id)
      from answers where quick+slow+waiting>0),'[]'),
    'people',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'open',open,'late',late) order by open desc,late desc,name,id) from people),'[]'),
    -- In a group under five, a count of who linked Telegram or muted reminders would point at one person.
    'reach',(select jsonb_build_object('people',count(*),'signedIn',count(*) filter(where signed_in),
        'telegram',case when count(*)>=5 then count(*) filter(where telegram) end,'reminders',case when count(*)>=5 then count(*) filter(where reminders) end) from reachable),
    'work',jsonb_build_object('total',(select count(*) from look),'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'unitId',x.unit_id,
        'reason',x.reason,'state',x.state,'due',x.due,'assignee',x.assignee_name) order by x.n)
      from (select l.*,row_number() over(order by array_position(array['late','stuck','unassigned','soon'],l.reason),l.due nulls last,l.title,l.id) n from look l order by n limit 50) x),'[]')),
    'deliverables',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'unitId',o.unit_id,'start',o.planned_start_on,'due',o.due,'state',o.state,'late',o.late,
        'done',s.done,'total',s.total) order by o.due nulls last,o.title,o.id)
      from (select * from outputs order by due nulls last,title,id limit 200) o
        cross join lateral(select count(*) filter(where t.workflow_state='done') done,count(*) total from public.work_items c join public.tasks t on t.work_item_id=c.id
          where c.parent_work_item_id=o.id and c.term_id=p_term_id and c.archived_at is null and t.workflow_state<>'cancelled') s),'[]')
  ) into result;

  -- When changes get saved, for the whole team only and never for a group small enough to point at someone.
  if everything and p_unit_id is null then
    select case when count(distinct a.actor_id)<5 then jsonb_build_object('state','small')
      else jsonb_build_object('state','available','cells',(select jsonb_agg(jsonb_build_object('day',x.d,'block',x.b,'n',x.n) order by x.d,x.b) from (
        select extract(isodow from e.occurred_at at time zone 'Asia/Manila')::integer d,floor(extract(hour from e.occurred_at at time zone 'Asia/Manila')/3)::integer b,count(*) n
        from public.audit_events e where e.term_id=p_term_id and e.occurred_at>=from_at group by 1,2) x)) end
      into usage from public.audit_events a where a.term_id=p_term_id and a.occurred_at>=from_at;
  end if;
  return result||jsonb_build_object('usage',usage);
end$$;
revoke all on function public.read_insights(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.read_insights(uuid,uuid,integer) to authenticated;

commit;

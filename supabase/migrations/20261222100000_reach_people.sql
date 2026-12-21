-- Reach people outside the app (UX proposal 2026-12, council-reviewed).
-- 1. member_client_state keeps when this person first saw the reminder card, last dismissed it and
--    opened the team calendar link. Counts only (Team setup shows totals); no tracking beyond that.
-- 2. public.record_reach_event: the signed-in member records one of those three.
-- 3. public.read_team_calendar: the shared Google Calendar's id for a term member, so the app can offer
--    an "Add the team calendar" link. Null while no calendar is connected.
-- 4. Team setup: telegramLinked and calendarAdded totals, and a 'telegram' nudge (email: nudge_telegram).
-- 5. Privacy registry: member_client_state changed shape, so its structure hash is re-recorded.
begin;

alter table app_private.member_client_state
  add column reach_seen_at timestamptz,
  add column reach_dismissed_at timestamptz,
  add column calendar_added_at timestamptz;

create or replace function public.record_reach_event(p_event text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare m public.term_memberships; now_at timestamptz:=statement_timestamp();
begin
  m:=app_private.client_state_actor();
  if p_event is null or p_event not in ('seen','dismissed','calendar') then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  insert into app_private.member_client_state as s(term_membership_id,reach_seen_at,reach_dismissed_at,calendar_added_at,last_active_at,updated_at)
    values(m.id,case when p_event='seen' then now_at end,case when p_event='dismissed' then now_at end,
      case when p_event='calendar' then now_at end,now_at,now_at)
    on conflict(term_membership_id) do update set
      reach_seen_at=case when p_event='seen' then coalesce(s.reach_seen_at,now_at) else s.reach_seen_at end,
      reach_dismissed_at=case when p_event='dismissed' then now_at else s.reach_dismissed_at end,
      calendar_added_at=case when p_event='calendar' then coalesce(s.calendar_added_at,now_at) else s.calendar_added_at end,
      updated_at=now_at;
  return app_private.client_state_json(m.id);
end;
$$;
revoke all on function public.record_reach_event(text) from public, anon;
grant execute on function public.record_reach_event(text) to authenticated;

create or replace function app_private.client_state_json(p_membership uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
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
      order by case d.deployment_type when 'head' then 0 else 1 end,d.effective_from,d.id limit 1) unit on true;
$$;

create or replace function public.read_team_calendar(p_term_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare m public.term_memberships; target record;
begin
  m:=app_private.client_state_actor();
  if m.term_id is distinct from p_term_id then raise exception using errcode='42501',message='command_permission_denied'; end if;
  select t.calendar_id,t.label into target from app_private.calendar_sync_targets t
    where t.term_id=p_term_id and t.state='connected' and t.calendar_id is not null;
  if target.calendar_id is null then return null; end if;
  return jsonb_build_object('calendarId',target.calendar_id,'label',target.label);
end;
$$;
revoke all on function public.read_team_calendar(uuid) from public, anon;
grant execute on function public.read_team_calendar(uuid) to authenticated;

-- Telegram nudge.
alter table app_private.member_nudges drop constraint member_nudges_kind_check;
alter table app_private.member_nudges add constraint member_nudges_kind_check
  check (kind in ('sign_in','install','tutorial','reminders','telegram'));
alter table app_private.email_digest_jobs drop constraint email_digest_jobs_kind_check;
alter table app_private.email_digest_jobs add constraint email_digest_jobs_kind_check check (kind in ('digest', 'task_due_soon', 'task_overdue',
  'deliverable_due_soon', 'deliverable_overdue', 'approval_waiting', 'announcement_unacknowledged', 'event_countdown', 'welcome',
  'nudge_sign_in', 'nudge_install', 'nudge_tutorial', 'nudge_reminders', 'nudge_telegram', 'weekly_digest', 'work_assigned', 'portal_update'));

create or replace function app_private.member_nudge_open(p_membership uuid, p_kind text)
returns boolean language sql stable security definer set search_path to '' as $$
  select case p_kind
    when 'sign_in' then exists(select 1 from public.term_memberships tm join public.members m on m.id=tm.member_id
      where tm.id=p_membership and (m.auth_user_id is null or m.account_state='invited'))
    when 'install' then not exists(select 1 from app_private.member_client_state s
      where s.term_membership_id=p_membership and s.installed_at is not null)
    when 'tutorial' then not exists(select 1 from app_private.member_client_state s
      where s.term_membership_id=p_membership and s.tutorial_done_at is not null)
    when 'reminders' then not app_private.member_reminders_on(p_membership)
    when 'telegram' then not exists(select 1 from app_private.telegram_links l where l.membership_id=p_membership and l.state='linked')
    else false end;
$$;

create or replace function public.nudge_members(p_term_id uuid, p_membership_ids uuid[], p_kind text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare actor public.term_memberships; target uuid; n integer:=0; day date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  actor:=app_private.roster_manager(p_term_id,true);
  if p_kind is null or p_kind not in ('sign_in','install','tutorial','reminders','telegram') or p_membership_ids is null
    or cardinality(p_membership_ids) not between 1 and 200 then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('member-nudges:'||p_term_id,0));
  for target in select tm.id from public.term_memberships tm
    where tm.id=any(p_membership_ids) and tm.term_id=p_term_id and tm.membership_kind='core' and tm.status='active'
      and tm.ends_at>statement_timestamp() order by tm.id
  loop
    if not app_private.member_nudge_open(target,p_kind) then continue; end if;
    insert into app_private.member_nudges(term_membership_id,kind,nudged_on,created_by) values(target,p_kind,day,actor.id)
      on conflict(term_membership_id,kind,nudged_on) do nothing;
    if not found then continue; end if;
    perform app_private.email_queue_transactional(p_term_id,target,'nudge_'||p_kind,'nudge:'||p_kind||':'||to_char(day,'YYYY-MM-DD'),
      statement_timestamp());
    n:=n+1;
  end loop;
  return jsonb_build_object('queued',n);
end;
$$;

create or replace function public.read_team_setup(p_term_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare people jsonb; positions jsonb;
begin
  perform app_private.roster_manager(p_term_id,false);
  with roster as materialized(
    select tm.id membership_id,m.id member_id,m.display_name,m.normalized_email,m.account_state,m.auth_user_id,tm.created_at
    from public.term_memberships tm join public.members m on m.id=tm.member_id
    where tm.term_id=p_term_id and tm.membership_kind='core' and tm.status in ('active','pending')),
  seat as(
    select distinct on (s.membership_id) s.membership_id,r.code role_code,r.name role_name,p.tier,u.code unit_code,u.name unit_name
    from app_private.tedx_seats s join app_private.tedx_positions p on p.role_id=s.role_id join public.roles r on r.id=s.role_id
      left join public.org_units u on u.id=p.unit_id
    where s.term_id=p_term_id and not s.revoked and s.ends_at>statement_timestamp()
    order by s.membership_id,case p.tier when 'leadership' then 0 when 'head' then 1 else 2 end,s.starts_at,s.id),
  unit as(
    select distinct on (d.term_membership_id) d.term_membership_id membership_id,u.code unit_code,u.name unit_name
    from public.unit_memberships d join public.org_units u on u.id=d.unit_id and u.archived_at is null
    where d.term_id=p_term_id and d.status='active' and d.effective_to>statement_timestamp()
    order by d.term_membership_id,case d.deployment_type when 'head' then 0 else 1 end,d.effective_from,d.id),
  rows as(
    select r.*,coalesce(seat.unit_code,unit.unit_code) committee_code,coalesce(seat.unit_name,unit.unit_name) committee,
      seat.role_name position,seat.role_code position_code,seat.tier position_tier,meta.wave,coalesce(meta.invited_at,r.created_at) invited_at,
      r.auth_user_id is not null and r.account_state='active' signed_in,u.last_sign_in_at,cs.last_active_at,
      cs.installed_at is not null installed,cs.tutorial_done_at is not null tutorial_done,coalesce(cs.tutorial_step,0) tutorial_step,
      app_private.member_reminders_on(r.membership_id) reminders_on,
      exists(select 1 from app_private.telegram_links l where l.membership_id=r.membership_id and l.state='linked') telegram_linked,
      cs.calendar_added_at is not null calendar_added,cs.reach_seen_at is not null reach_seen,cs.reach_dismissed_at is not null reach_dismissed
    from roster r left join seat on seat.membership_id=r.membership_id left join unit on unit.membership_id=r.membership_id
      left join app_private.member_roster_meta meta on meta.term_membership_id=r.membership_id
      left join app_private.member_client_state cs on cs.term_membership_id=r.membership_id
      left join auth.users u on u.id=r.auth_user_id)
  select jsonb_build_object(
    'list',coalesce(jsonb_agg(jsonb_build_object('membershipId',membership_id,'memberId',member_id,'name',display_name,
      'email',normalized_email,'committee',committee,'committeeCode',committee_code,'position',position,
      'positionCode',position_code,'positionTier',position_tier,'wave',wave,
      'accountState',account_state,'signedIn',signed_in,'lastSignInAt',last_sign_in_at,'lastActiveAt',last_active_at,
      'installed',installed,'tutorialDone',tutorial_done,'tutorialStep',tutorial_step,'remindersOn',reminders_on,
      'telegramLinked',telegram_linked,'calendarAdded',calendar_added,'invitedAt',invited_at) order by committee nulls last,display_name,membership_id),'[]'::jsonb),
    'totals',jsonb_build_object('people',count(*),'signedIn',count(*) filter(where signed_in),
      'installed',count(*) filter(where installed),'tutorialDone',count(*) filter(where tutorial_done),
      'remindersOn',count(*) filter(where reminders_on),'neverOpened',count(*) filter(where last_active_at is null),
      'telegramLinked',count(*) filter(where telegram_linked),'calendarAdded',count(*) filter(where calendar_added),
      'reachSeen',count(*) filter(where reach_seen),'reachDismissed',count(*) filter(where reach_dismissed)))
  into people from rows;
  positions := public.read_roster_positions(p_term_id);
  return jsonb_build_object('people',people->'list','totals',people->'totals','canAssignAll',positions->'canAssignAll',
    'openPositions',coalesce((select jsonb_agg(x||jsonb_build_object('open',(x->>'holders')::int=0) order by o)
      from jsonb_array_elements(positions->'positions') with ordinality e(x,o)),'[]'::jsonb));
end;
$$;

update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
  where source_key in ('app_private.member_client_state','app_private.member_nudges','app_private.email_digest_jobs')
    and structure_hash is distinct from app_private.disposition_structure(source_key);

commit;

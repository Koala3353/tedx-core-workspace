-- Email parity with Telegram for new work: "You have a new task/deliverable" emails.
--
-- Telegram already alerts the assignee for every new task and deliverable notification. Email only sent
-- due-soon, overdue, approval, announcement and countdown reminders, so a member who chose email never
-- heard about new work until it was nearly due. This adds one email kind, work_assigned:
--   - only for members who turned email reminders on and whose alert timing is "Right away",
--   - only for in-app notifications from create_task, assign_task or create_deliverable events in the
--     last 24 hours that are still unread (reading it in the app first cancels the email),
--   - never for work the member assigned to themselves,
--   - at most one per work item per member (reassigning the same person later does not send again),
--   - inside the usual 08:00-20:00 Manila window, under the same sender approval and daily cap.
-- Queued by the existing reminder run (dispatch-notifications -> enqueue_notification_reminders), sent
-- by email-adapter with the work_assigned template (supabase/functions/email-adapter/templates.ts).
begin;

alter table app_private.email_digest_jobs drop constraint email_digest_jobs_kind_check,
  add constraint email_digest_jobs_kind_check check(kind in ('digest','task_due_soon','task_overdue','deliverable_due_soon',
    'deliverable_overdue','approval_waiting','announcement_unacknowledged','event_countdown','welcome','nudge_sign_in',
    'nudge_install','nudge_tutorial','nudge_reminders','weekly_digest','work_assigned'));
update app_private.disposition_sources set structure_hash=app_private.disposition_structure(source_key)
  where source_key='app_private.email_digest_jobs';

-- Content: work_assigned here, every other kind delegated unchanged.
alter function app_private.email_reminder_content_v2(text,jsonb,uuid,uuid,date,timestamptz)
  rename to email_reminder_content_v2_before_assigned;
create function app_private.email_reminder_content_v2(p_kind text,p_payload jsonb,p_membership uuid,p_term uuid,p_day date,
  p_now timestamptz) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare n public.notifications; w public.work_items;
begin
  if p_kind is distinct from 'work_assigned' then
    return app_private.email_reminder_content_v2_before_assigned(p_kind,p_payload,p_membership,p_term,p_day,p_now);
  end if;
  if p_payload is null or p_membership is null or p_term is null or p_now is null
    or coalesce(p_payload->>'notificationId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or exists(select 1 from public.notification_preferences np where np.membership_id=p_membership and np.mode<>'immediate') then
    return null;
  end if;
  select * into n from public.notifications where id=(p_payload->>'notificationId')::uuid and recipient_id=p_membership;
  if n.id is null or n.read_at is not null or n.created_at<=p_now-interval '24 hours' or n.target_kind not in ('task','deliverable') then
    return null;
  end if;
  select * into w from public.work_items where id=n.target_id and kind=n.target_kind and term_id=p_term and archived_at is null;
  if w.id is null or not coalesce(app_private.notification_pending(w),false)
    or app_private.notification_assignee(w) is distinct from p_membership then return null; end if;
  return jsonb_build_object('type','work_assigned','path',w.kind||'s/'||w.id,'kind',w.kind,'title',left(w.title,160),
    'dueOn',coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date));
end;
$$;

create function app_private.email_enqueue_assignments(p_term_id uuid,p_now timestamptz,p_limit integer) returns integer
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare a app_private.email_sender_approvals; day date; local_time time; candidate record; added integer; n integer:=0;
begin
  if p_term_id is null or p_now is null or not isfinite(p_now) or p_limit is null or p_limit<1 or p_limit>100 then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  select * into a from app_private.email_sender_approvals where term_id=p_term_id;
  if not found or not app_private.email_approval_live(a,p_now) or app_private.email_quota_blocked(a,p_now) then return 0; end if;
  day:=(p_now at time zone 'Asia/Manila')::date;
  local_time:=(p_now at time zone 'Asia/Manila')::time;
  if local_time<time '08:00' or local_time>=time '20:00' then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('email-reminders:'||p_term_id,0));
  for candidate in
    select pr.membership_id,pr.generation,pr.email_hash,nt.id notification_id,w.id work_id
    from app_private.email_digest_preferences pr
      join public.term_memberships tm on tm.id=pr.membership_id and tm.term_id=p_term_id
      join public.members m on m.id=tm.member_id
      join public.notifications nt on nt.recipient_id=pr.membership_id and nt.read_at is null
        and nt.created_at>p_now-interval '24 hours' and nt.created_at>=pr.opted_at and nt.target_kind in ('task','deliverable')
      join public.outbox_jobs j on j.id=nt.job_id and j.event_type in ('create_task','assign_task','create_deliverable')
      join public.work_items w on w.id=nt.target_id and w.kind=nt.target_kind and w.term_id=p_term_id
    where pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
      and pr.email_hash=encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id),'UTF8')),'hex')
      and not exists(select 1 from public.notification_preferences np where np.membership_id=pr.membership_id and np.mode<>'immediate')
      and (j.created_by is null or m.auth_user_id is null or j.created_by<>m.auth_user_id)
      and not exists(select 1 from app_private.email_digest_jobs x where x.membership_id=pr.membership_id
        and x.reminder_key='assigned:'||w.id)
    order by nt.created_at,nt.id
  loop
    exit when n>=p_limit;
    if app_private.email_reminder_content_v2('work_assigned',jsonb_build_object('notificationId',candidate.notification_id),
      candidate.membership_id,p_term_id,day,p_now) is null then
      continue;
    end if;
    insert into app_private.email_digest_jobs(term_id,membership_id,generation,email_hash,digest_day,next_at,kind,reminder_key,payload)
      values(p_term_id,candidate.membership_id,candidate.generation,candidate.email_hash,day,p_now,'work_assigned',
        'assigned:'||candidate.work_id,jsonb_build_object('notificationId',candidate.notification_id))
      on conflict(membership_id,reminder_key) do nothing;
    get diagnostics added=row_count;
    n:=n+added;
  end loop;
  return n;
end;
$$;

-- Keep the current pipeline untouched and add the assignment pass after it. Never raises for email.
alter function public.enqueue_notification_reminders(integer) set schema app_private;
alter function app_private.enqueue_notification_reminders(integer) rename to enqueue_notification_reminders_before_assigned;
create function public.enqueue_notification_reminders(p_limit integer default 100) returns integer
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare n integer; term uuid;
begin
  n:=app_private.enqueue_notification_reminders_before_assigned(p_limit);
  for term in select s.term_id from app_private.email_sender_approvals s where s.revoked_at is null order by s.term_id loop
    begin
      n:=n+app_private.email_enqueue_assignments(term,statement_timestamp(),p_limit);
    exception when others then
      raise warning using message='email_assignment_enqueue_failed',detail=sqlstate;
    end;
  end loop;
  return n;
end;
$$;

revoke all on function app_private.email_reminder_content_v2(text,jsonb,uuid,uuid,date,timestamptz),
  app_private.email_reminder_content_v2_before_assigned(text,jsonb,uuid,uuid,date,timestamptz),
  app_private.email_enqueue_assignments(uuid,timestamptz,integer),
  app_private.enqueue_notification_reminders_before_assigned(integer)
  from public,anon,authenticated,service_role;
revoke all on function public.enqueue_notification_reminders(integer) from public,anon,authenticated;
grant execute on function public.enqueue_notification_reminders(integer) to service_role;

commit;

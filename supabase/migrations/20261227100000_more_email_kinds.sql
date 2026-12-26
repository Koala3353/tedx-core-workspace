-- More kinds of email, and alert settings by topic and channel (owner request, 2026-12-26).
--
-- What already went out by email: new work, due soon, overdue, a review waiting for over a day, an announcement to
-- confirm, the event countdown, the weekly summary, welcome and setup nudges, and 'portal_update' for requests,
-- handovers, announcements, developer replies, "waiting for your OK", more time asked and answered, and "added to a task".
--
-- What this adds:
--   portal_update  now also covers comments and mentions, work that was approved or sent back (with the note), and
--                  committee agreements. The person who made the change is never told about it.
--   calendar.*     a committee or team event was moved, cancelled, or is tomorrow (new notifications).
--   team.role      you were given a role or added to a committee (new notification).
--   task.helping   a task you help with has a new date, is stuck, finished or cancelled (new notification).
--   daily_summary  one morning email with what is due, today's events and what changed. It replaces every single alert
--                  for people who choose the morning summary, which until now had no email of its own.
--   heads_monday   the Monday email for heads and PMs: late, no date, no person, waiting for an OK. It is sent instead of
--                  the weekly summary (same dedupe key), so nobody gets two on Monday.
--   test           the "Send me a test email" button, only to the signed-in person's own address.
--
-- Alert settings: app_private.notification_kind_preferences now holds one row per person, topic and channel (email,
-- telegram, device). A missing row means the default in app_private.alert_default. The defaults keep everything people get
-- today; new things that are not addressed to one person (event changes by email, tasks you help with) start off and only
-- appear in the morning summary. Presets write a full set of rows.
--
-- Quiet hours, the daily cap, the opt-in, bounce handling and the unique (membership, reminder_key) all stay as they were.
-- Deploy the site first (the old page rejects /calendar and /account links under the bell), then the email function, then
-- this migration. Needs 20261226100000.
begin;

-- ---------- Tables ----------

alter table app_private.email_digest_jobs drop constraint email_digest_jobs_kind_check;
alter table app_private.email_digest_jobs add constraint email_digest_jobs_kind_check check (kind in ('digest', 'task_due_soon', 'task_overdue',
  'deliverable_due_soon', 'deliverable_overdue', 'approval_waiting', 'announcement_unacknowledged', 'event_countdown', 'welcome',
  'nudge_sign_in', 'nudge_install', 'nudge_tutorial', 'nudge_reminders', 'nudge_telegram', 'weekly_digest', 'work_assigned', 'portal_update',
  'daily_summary', 'heads_monday', 'test'));

alter table app_private.notification_kind_preferences
  add column channel text not null default 'email' constraint notification_kind_preferences_channel_check check (channel in ('email', 'telegram', 'device')),
  drop constraint notification_kind_preferences_pkey,
  drop constraint notification_kind_preferences_kind_group_check;
alter table app_private.notification_kind_preferences alter column channel drop default,
  add primary key (membership_id, kind_group, channel),
  add constraint notification_kind_preferences_kind_group_check check (kind_group in ('assigned', 'deadlines', 'reviews', 'requests', 'handoffs',
    'answers', 'comments', 'changes', 'helping', 'announcements', 'calendar', 'team', 'feature_requests', 'developer', 'daily', 'weekly'));
-- An old switch covered every channel.
insert into app_private.notification_kind_preferences(membership_id, kind_group, channel, enabled, updated_at)
  select p.membership_id, p.kind_group, c.channel, p.enabled, p.updated_at from app_private.notification_kind_preferences p
    cross join (values ('telegram'), ('device')) c(channel) where p.channel = 'email';

update app_private.disposition_sources set key_columns = array['membership_id', 'kind_group', 'channel'],
  query_sql = replace(query_sql, 'x.kind_group]', 'x.kind_group,x.channel]'),
  structure_hash = app_private.disposition_structure(source_key)
where source_key = 'app_private.notification_kind_preferences';
update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
where source_key = 'app_private.email_digest_jobs';

-- ---------- Topics and switches ----------

-- The settings topic of a stored notification.
create function app_private.notification_topic(n public.notifications) returns text
language plpgsql stable security definer set search_path = '' as $$
declare j public.outbox_jobs;
begin
  if n.target_kind = 'portal' then
    return case when n.kind like 'developer.%' then 'developer' when n.kind like 'feature.%' then 'feature_requests' when n.kind = 'announcement' then 'announcements'
      when n.kind like 'review.%' or n.kind in ('task.more_time', 'task.stuck') then 'reviews' when n.kind like 'task.time_%' then 'answers'
      when n.kind = 'task.shared' then 'assigned' when n.kind = 'task.helping' then 'helping' when n.kind like 'handoff.%' then 'handoffs'
      when n.kind like 'calendar.%' then 'calendar' when n.kind like 'team.%' then 'team' else 'changes' end;
  end if;
  if n.target_kind in ('request', 'agreement') then return 'requests'; end if;
  if n.target_kind = 'handoff' then return 'handoffs'; end if;
  if n.target_kind = 'mention' then return 'comments'; end if;
  select * into j from public.outbox_jobs where id = n.job_id;
  return case when j.event_type in ('create_task', 'assign_task', 'create_deliverable') then 'assigned'
    when j.event_type in ('work_due', 'work_overdue') then 'deadlines' when j.event_type in ('add_comment', 'comment_mentions') then 'comments'
    when j.event_type = 'submit_deliverable' then 'reviews' when j.event_type in ('accept_deliverable', 'reopen_deliverable') then 'answers'
    when app_private.task_review_answer(j) is not null then 'answers' else 'changes' end;
end;
$$;

-- For a task that was waiting for an OK: how the check ended, who decided and their note. Null for any other change.
create function app_private.task_review_answer(j public.outbox_jobs) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('approved', now_.state = 'done', 'who', (select m.display_name from public.members m where m.auth_user_id = now_.actor_id),
      'note', case when now_.reason not in ('Marked done', 'Status updated', 'Sent back for changes', 'Undone', 'Marked done from Telegram') then now_.reason end))
  from public.task_revisions now_
    join lateral (select r.state from public.task_revisions r where r.work_item_id = now_.work_item_id and r.work_version < now_.work_version
      order by r.work_version desc limit 1) before_ on before_.state = 'ready_for_review'
    left join public.members owner on owner.id = now_.assignee_id
  where j.event_type = 'transition_task' and now_.work_item_id = j.work_item_id and coalesce(j.payload->>'version', '') ~ '^[0-9]{1,9}$'
    and now_.work_version = (j.payload->>'version')::integer and now_.state in ('done', 'in_progress') and now_.actor_id is distinct from owner.auth_user_id
$$;

create function app_private.alert_mode(p_membership uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select np.mode from public.notification_preferences np where np.membership_id = p_membership), 'immediate')
$$;

-- What a person gets before they change anything. In summary mode everything counts, because it all fits in one message.
create function app_private.alert_default(p_topic text, p_channel text, p_mode text) returns boolean
language sql immutable set search_path = '' as $$
  select case when p_mode = 'digest' then true when p_topic = 'helping' then false when p_channel = 'email' then p_topic not in ('changes', 'calendar', 'daily') else true end
$$;

create function app_private.alert_on(p_membership uuid, p_topic text, p_channel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.enabled from app_private.notification_kind_preferences p
      where p.membership_id = p_membership and p.kind_group = p_topic and p.channel = p_channel),
    app_private.alert_default(p_topic, p_channel, app_private.alert_mode(p_membership)))
$$;

-- Whether one kind of email may go to this person now. 'portal_update' checks its own topic as well.
create function app_private.alert_email_allowed(p_membership uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_kind like 'nudge_%' or p_kind in ('welcome', 'test') then true
    when x.mode = 'mute' then false
    when p_kind = 'daily_summary' then app_private.alert_on(p_membership, 'daily', 'email')
    when p_kind in ('weekly_digest', 'heads_monday') then app_private.alert_on(p_membership, 'weekly', 'email')
    when x.mode <> 'immediate' then false
    when p_kind like '%_due_soon' or p_kind like '%_overdue' then app_private.alert_on(p_membership, 'deadlines', 'email')
    when p_kind in ('approval_waiting', 'announcement_unacknowledged') then app_private.alert_on(p_membership, 'reviews', 'email')
    when p_kind = 'event_countdown' then app_private.alert_on(p_membership, 'announcements', 'email')
    when p_kind = 'work_assigned' then app_private.alert_on(p_membership, 'assigned', 'email')
    else true end
  from (select app_private.alert_mode(p_membership) mode) x
$$;

-- ---------- What the alert says ----------

alter function app_private.notification_detail(public.notifications, jsonb) rename to notification_detail_before_answers;
create function app_private.notification_detail(n public.notifications, p_row jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare d jsonb; j public.outbox_jobs; w public.work_items; r app_private.more_time_requests; answer jsonb; who text; note text; ordinary boolean; version integer;
begin
  d := app_private.notification_detail_before_answers(n, case when n.kind like 'calendar.%' then p_row || '{"href": "/calendar"}' else p_row end);
  if d is null then return null; end if;
  -- The event id keeps two events of one month apart where alerts are grouped by path.
  if n.kind like 'calendar.%' then return d || jsonb_build_object('path', 'calendar?month=' || right(n.payload->>'href', 7) || '&event=' || n.target_id); end if;
  if n.kind in ('task.more_time', 'task.time_agreed', 'task.time_refused', 'task.stuck', 'task.helping') then
    if n.kind in ('task.stuck', 'task.helping') then select * into w from public.work_items where id = n.target_id;
    else
      select * into r from app_private.more_time_requests where id = n.target_id;
      select * into w from public.work_items where id = r.work_item_id;
    end if;
    if w.id is null then return d; end if;
    ordinary := w.classification = 'ordinary';
    d := d || jsonb_strip_nulls(jsonb_build_object('title', case when ordinary then app_private.notification_text(w.title, 120) else 'A private task' end,
      'committee', case when ordinary then app_private.notification_text(app_private.notification_unit_name(w.lead_unit_id), 60) end));
    if n.kind = 'task.more_time' then
      return d || jsonb_strip_nulls(jsonb_build_object('due', to_char(r.current_due, 'YYYY-MM-DD'), 'dueAsked', to_char(r.proposed_due, 'YYYY-MM-DD'),
        'excerpt', case when ordinary then app_private.notification_text(r.note, 200) end));
    elsif n.kind = 'task.stuck' then
      return d || jsonb_strip_nulls(jsonb_build_object('due', to_char(app_private.work_due_day(w), 'YYYY-MM-DD'),
        'excerpt', case when ordinary then (select app_private.notification_text(t.blocked_reason, 200) from public.tasks t where t.work_item_id = w.id) end));
    end if;
    return d || jsonb_strip_nulls(jsonb_build_object('due', to_char(app_private.work_due_day(w), 'YYYY-MM-DD')));
  end if;
  if n.target_kind not in ('task', 'deliverable') then return d; end if;

  select * into j from public.outbox_jobs where id = n.job_id;
  select * into w from public.work_items where id = n.target_id;
  ordinary := w.classification = 'ordinary';
  answer := app_private.task_review_answer(j);
  if answer is not null then
    who := app_private.notification_text(answer->>'who', 40);
    return d || jsonb_strip_nulls(jsonb_build_object('event', case when (answer->>'approved')::boolean then 'task.approved' else 'task.sent_back' end,
      'headline', case when (answer->>'approved')::boolean then coalesce(who || ' approved your work', 'Your work was approved')
        else coalesce(who || ' sent your task back', 'Your task was sent back') end, 'who', who,
      'excerpt', case when ordinary then app_private.notification_text(answer->>'note', 200) end));
  end if;
  if j.event_type in ('accept_deliverable', 'reopen_deliverable') and ordinary and coalesce(j.payload->>'version', '') ~ '^[0-9]{1,9}$' then
    version := (j.payload->>'version')::integer;
    select app_private.notification_text(m.display_name, 60), app_private.notification_text(v.reason, 200) into who, note
      from public.deliverable_revisions v left join public.members m on m.auth_user_id = v.actor_id
      where v.work_item_id = w.id and v.work_version = version limit 1;
    return d || jsonb_strip_nulls(jsonb_build_object('who', who, 'excerpt', case when length(note) > 12 then note end));
  end if;
  return d;
end;
$$;

-- Event links are checked against who can see the event now.
alter function app_private.portal_notification_row(public.notifications) rename to portal_notification_row_before_calendar;
create function app_private.portal_notification_row(n public.notifications) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if n.kind like 'calendar.%' and not exists(select 1 from public.calendar_events e join public.work_items w on w.id = e.work_item_id
      where e.work_item_id = n.target_id and app_private.calendar_visible(w, e)) then return null; end if;
  return app_private.portal_notification_row_before_calendar(n);
end;
$$;

-- ---------- New notifications ----------

create function app_private.event_when(e public.calendar_events) returns text
language sql stable set search_path = '' as $$
  select case when e.all_day then case when e.end_on > e.start_on + 1 then to_char(e.start_on, 'Dy, Mon FMDD') || ' to ' || to_char(e.end_on - 1, 'Dy, Mon FMDD')
      else to_char(e.start_on, 'Dy, Mon FMDD') end
    else to_char(e.starts_at at time zone 'Asia/Manila', 'Dy, Mon FMDD "at" FMHH12:MI AM') end
$$;

create function app_private.event_first_day(e public.calendar_events) returns date
language sql stable set search_path = '' as $$
  select case when e.all_day then e.start_on else (e.starts_at at time zone 'Asia/Manila')::date end
$$;

create function app_private.event_href(e public.calendar_events) returns text
language sql stable set search_path = '' as $$ select '/calendar?month=' || to_char(app_private.event_first_day(e), 'YYYY-MM') $$;

-- Everyone a core or committee event is for. Restricted events tell nobody.
create function app_private.event_people(e public.calendar_events) returns table(membership_id uuid, subject uuid)
language sql stable security definer set search_path = '' as $$
  select tm.id, m.auth_user_id from public.work_items w join public.term_memberships tm on tm.term_id = w.term_id
    join public.members m on m.id = tm.member_id and m.account_state = 'active'
  where w.id = e.work_item_id and w.archived_at is null and tm.membership_kind = 'core' and tm.status = 'active' and tm.ends_at > statement_timestamp()
    and (e.visibility = 'core' or (e.visibility = 'unit' and w.lead_unit_id is not null and exists(select 1 from public.unit_memberships d
      where d.term_membership_id = tm.id and d.unit_id = w.lead_unit_id and d.status = 'active' and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp())))
$$;

create function app_private.notify_event_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare was public.calendar_events; now_ public.calendar_events; today date := (statement_timestamp() at time zone 'Asia/Manila')::date; person record; what text; title text; body text;
begin
  select (jsonb_populate_record(null::public.calendar_events, v.snapshot)).* into was from public.calendar_event_versions v
    where v.work_item_id = new.work_item_id and v.version < new.version order by v.version desc limit 1;
  if was.work_item_id is null or was.state = 'cancelled' then return null; end if;
  now_ := jsonb_populate_record(null::public.calendar_events, new.snapshot);
  if greatest(app_private.event_first_day(was), app_private.event_first_day(now_)) < today then return null; end if;
  if now_.state = 'cancelled' then
    what := 'cancelled'; title := 'Event cancelled'; body := left(now_.title, 120) || ', which was on ' || app_private.event_when(was);
  elsif (was.all_day, was.start_on, was.end_on, was.starts_at) is distinct from (now_.all_day, now_.start_on, now_.end_on, now_.starts_at) then
    what := 'moved'; title := 'Event moved'; body := left(now_.title, 120) || ' is now on ' || app_private.event_when(now_) || ', not ' || app_private.event_when(was);
  else return null; end if;
  for person in select p.* from app_private.event_people(now_) p where p.subject is distinct from new.actor_id loop
    perform app_private.notify(person.membership_id, 'calendar.' || what, new.work_item_id, title, body, app_private.event_href(now_), 'cal:' || new.work_item_id || ':' || new.version, false);
  end loop;
  return null;
exception when others then
  raise warning using message = 'event_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_event_change after insert on public.calendar_event_versions for each row execute function app_private.notify_event_change();

-- Between 5 PM and 8 PM Manila, one notice per event that starts tomorrow. Returns how many people were told.
create function app_private.notify_events_tomorrow(p_now timestamptz) returns integer
language plpgsql security definer set search_path = '' as $$
declare local_at timestamp := p_now at time zone 'Asia/Manila'; e public.calendar_events; person record; n integer := 0;
begin
  if local_at::time < time '17:00' or local_at::time >= time '20:00' then return 0; end if;
  for e in select x.* from public.calendar_events x join public.work_items w on w.id = x.work_item_id and w.archived_at is null
      join public.terms t on t.id = w.term_id and t.state = 'active'
      where x.state = 'confirmed' and x.visibility in ('core', 'unit') and app_private.event_first_day(x) = local_at::date + 1 order by x.work_item_id limit 50 loop
    for person in select p.* from app_private.event_people(e) p loop
      if app_private.notify(person.membership_id, 'calendar.tomorrow', e.work_item_id, 'Tomorrow on the calendar',
        left(e.title, 140) || case when e.all_day then '' else ', at ' || to_char(e.starts_at at time zone 'Asia/Manila', 'FMHH12:MI AM') end
          || case when nullif(btrim(e.location), '') is not null then ', ' || left(btrim(e.location), 60) else '' end,
        app_private.event_href(e), 'cal:tomorrow:' || e.work_item_id || ':' || (local_at::date + 1), false) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end;
$$;

-- You were given a role. People who have never signed in get the welcome email instead.
create function app_private.notify_new_role() returns trigger
language plpgsql security definer set search_path = '' as $$
declare role_name text; unit_name text; subject uuid; tier text;
begin
  if new.revoked or new.ends_at <= statement_timestamp() or (tg_op = 'UPDATE' and old.role_id = new.role_id) then return null; end if;
  select r.name, u.name, p.tier into role_name, unit_name, tier from public.roles r left join app_private.tedx_positions p on p.role_id = r.id
    left join public.org_units u on u.id = p.unit_id where r.id = new.role_id;
  select m.auth_user_id into subject from public.term_memberships tm join public.members m on m.id = tm.member_id where tm.id = new.membership_id;
  if role_name is null or subject is null or subject = auth.uid() then return null; end if;
  perform app_private.notify(new.membership_id, 'team.role', new.id, case when tier = 'core' then 'You are now part of ' || coalesce(left(unit_name, 60), 'a committee') else 'You have a new role' end,
    left(role_name, 100) || case when unit_name is not null and position(lower(unit_name) in lower(role_name)) = 0 then ', ' || left(unit_name, 60) else '' end,
    case when unit_name is not null then '/committee' else '/account' end, 'role:' || new.id || ':' || new.role_id, false);
  return null;
exception when others then
  raise warning using message = 'role_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_new_role after insert or update of role_id on app_private.tedx_seats for each row execute function app_private.notify_new_role();

-- A task you help with has a new date, is stuck, finished or cancelled.
create function app_private.notify_helpers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare was public.task_revisions; w public.work_items; helper record; title text; due date;
begin
  select * into was from public.task_revisions r where r.work_item_id = new.work_item_id and r.work_version < new.work_version order by r.work_version desc limit 1;
  if was.work_item_id is null then return null; end if;
  due := coalesce(new.due_on, (new.due_at at time zone 'Asia/Manila')::date);
  title := case when new.state = 'done' and was.state <> 'done' then 'A task you help with is done'
    when new.state = 'cancelled' and was.state <> 'cancelled' then 'A task you help with was cancelled'
    when new.state = 'blocked' and was.state <> 'blocked' then 'A task you help with is stuck'
    when new.state not in ('done', 'cancelled') and due is distinct from coalesce(was.due_on, (was.due_at at time zone 'Asia/Manila')::date)
      then case when due is null then 'A task you help with has no due date now' else 'A task you help with is now due ' || to_char(due, 'FMDD Mon') end end;
  if title is null then return null; end if;
  select * into w from public.work_items where id = new.work_item_id;
  for helper in select c.member_id from public.task_collaborators c join public.members m on m.id = c.member_id
      where c.work_item_id = new.work_item_id and c.member_id is distinct from new.assignee_id and m.auth_user_id is distinct from new.actor_id loop
    perform app_private.notify_member(w.term_id, helper.member_id, 'task.helping', w.id, title,
      case when w.classification = 'ordinary' then left(w.title, 140) else 'A private task' end, '/tasks/' || w.id, 'help:' || w.id || ':' || new.work_version, false);
  end loop;
  return null;
exception when others then
  raise warning using message = 'helper_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_helpers after insert on public.task_revisions for each row execute function app_private.notify_helpers();

-- ---------- Phone ----------

create or replace function app_private.push_message(n public.notifications, p_row jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare href text := p_row->>'href'; d jsonb; facts text; due text; topic text := app_private.notification_topic(n);
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  if not app_private.alert_on(n.recipient_id, topic, 'device') then return null; end if;
  if n.target_kind in ('portal', 'request', 'mention', 'handoff', 'agreement') or topic = 'answers' then
    d := app_private.notification_detail(n, p_row);
    if d->>'due' is not null then
      due := app_private.telegram_due_label((d->>'due')::date, today);
      due := upper(left(due, 1)) || substr(due, 2);
    end if;
    facts := concat_ws(' · ', d->>'title', case when position(coalesce(d->>'who', '') in coalesce(d->>'headline', '')) = 0 then d->>'who' end, d->>'committee', d->>'code', due);
    return jsonb_build_object('title', left(coalesce(d->>'headline', nullif(p_row->>'label', ''), 'Workspace update'), 120),
      'body', left(coalesce(nullif(concat_ws(E'\n', nullif(facts, ''), '"' || (d->>'excerpt') || '"'), ''),
        nullif(p_row->>'subject', ''), 'Open the workspace to see it.'), 300),
      'url', href, 'tag', href, 'urgency', 'normal');
  end if;
  return app_private.push_message_before_portal(n, p_row);
end;
$$;

-- ---------- Telegram ----------

-- Single alerts, by topic. People on a summary get everything in "Your day" instead of a second morning message.
create or replace function app_private.telegram_sources(l app_private.telegram_links)
returns table(notification_id uuid, mode text, digest_day date, send_at timestamptz)
language sql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
  select s.* from (
    select * from app_private.telegram_sources_before_portal(l)
    union all
    select c.id, 'immediate', null::date, app_private.telegram_not_before('immediate', c.created_at at time zone 'Asia/Manila')
    from (select x.id, x.created_at from public.notifications x left join public.notification_preferences pref on pref.membership_id = x.recipient_id
      left join public.outbox_jobs j on j.id = x.job_id
      where x.recipient_id = l.membership_id and x.read_at is null and x.created_at >= greatest(l.linked_at, pref.updated_at)
        and x.created_at > statement_timestamp() - interval '3 days'
        -- Approved work is finished, so the query above leaves it out.
        and (x.target_kind in ('portal', 'request') or (x.target_kind = 'task' and j.event_type = 'transition_task' and app_private.task_review_answer(j)->>'approved' = 'true'))) c
  ) s join public.notifications n on n.id = s.notification_id
  where app_private.alert_mode(l.membership_id) = 'immediate' and app_private.alert_on(l.membership_id, app_private.notification_topic(n), 'telegram')
$$;

-- "Your day": what is due, and for people on the morning summary also what changed since yesterday.
alter function app_private.telegram_day_items(app_private.telegram_links, timestamptz) rename to telegram_day_items_due;
create function app_private.telegram_day_items(p_link app_private.telegram_links, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare items jsonb; claims text; n public.notifications; detail jsonb; seen text[];
begin
  if app_private.alert_mode(p_link.membership_id) = 'mute' or not app_private.alert_on(p_link.membership_id, 'daily', 'telegram') then return '[]'::jsonb; end if;
  items := app_private.telegram_day_items_due(p_link, p_now);
  if app_private.alert_mode(p_link.membership_id) <> 'digest' then return items; end if;
  select coalesce(array_agg(x->>'path'), '{}') into seen from jsonb_array_elements(items) x;
  claims := current_setting('request.jwt.claims', true);
  begin
    perform app_private.telegram_as_member(p_link.membership_id);
    for n in select x.* from public.notifications x where x.recipient_id = p_link.membership_id and x.read_at is null and x.created_at > p_now - interval '24 hours'
        order by x.created_at desc, x.id limit 40 loop
      exit when jsonb_array_length(items) >= 5;
      if app_private.notification_topic(n) in ('deadlines') or not app_private.alert_on(p_link.membership_id, app_private.notification_topic(n), 'telegram') then continue; end if;
      detail := app_private.notification_detail(n, app_private.notification_row(n));
      if detail is null or detail->>'path' = any(seen) then continue; end if;
      seen := seen || (detail->>'path');
      items := items || jsonb_build_array(jsonb_build_object('kind', 'update') || detail);
    end loop;
  exception when others then
    raise warning using message = 'telegram_day_updates_failed', detail = sqlstate;
  end;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  return items;
end;
$$;

alter function app_private.telegram_week_summary(app_private.telegram_links, date) rename to telegram_week_counts;
create function app_private.telegram_week_summary(p_link app_private.telegram_links, p_today date) returns jsonb
language sql security definer set search_path = '' as $$
  select case when app_private.alert_mode(p_link.membership_id) <> 'mute' and app_private.alert_on(p_link.membership_id, 'weekly', 'telegram') then app_private.telegram_week_counts(p_link, p_today) end
$$;

-- ---------- Email content ----------

-- The morning summary: work that is late or due by tomorrow, today's events, and up to six unread updates of the last day.
create function app_private.email_daily_content(p_membership uuid, p_term uuid, p_day date, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare person uuid; work jsonb; events jsonb; updates jsonb := '[]'; late integer; due integer; total integer := 0; more integer := 0; n public.notifications;
  detail jsonb; seen text[] := '{}'; days integer; claims text := current_setting('request.jwt.claims', true);
begin
  if (p_now at time zone 'Asia/Manila')::date <> p_day then return null; end if;
  select tm.member_id into person from public.term_memberships tm where tm.id = p_membership and tm.term_id = p_term;
  if person is null then return null; end if;
  select case when t.event_date - p_day in (30, 14, 7, 1) then t.event_date - p_day end into days from public.terms t where t.id = p_term;
  if app_private.alert_on(p_membership, 'deadlines', 'email') then
    select count(*) filter (where x.day < p_day), count(*) filter (where x.day = p_day),
      jsonb_agg(jsonb_build_object('title', x.title, 'due', x.day, 'path', x.kind || 's/' || x.id) order by x.day, x.id) filter (where x.place <= 5)
      into late, due, work
    from (select w.id, w.kind, left(w.title, 120) title, app_private.work_due_day(w) as day, row_number() over (order by app_private.work_due_day(w), w.id) place
      from public.work_items w where w.term_id = p_term and w.owner_member_id = person and w.kind in ('task', 'deliverable') and w.archived_at is null
        and app_private.work_due_day(w) <= p_day + 1 and app_private.notification_pending(w)) x;
  end if;
  begin
    perform app_private.telegram_as_member(p_membership);
    if app_private.alert_on(p_membership, 'calendar', 'email') then
      select jsonb_agg(jsonb_build_object('title', left(x.title, 120), 'when', case when x.all_day then 'All day' else to_char(x.starts_at at time zone 'Asia/Manila', 'FMHH12:MI AM') end)
          order by x.all_day desc, x.starts_at, x.work_item_id) into events
        from (select e.* from public.calendar_events e join public.work_items w on w.id = e.work_item_id
          where w.term_id = p_term and e.state = 'confirmed' and app_private.calendar_visible(w, e)
            and case when e.all_day then p_day >= e.start_on and p_day < e.end_on else (e.starts_at at time zone 'Asia/Manila')::date = p_day end
          order by e.all_day desc, e.starts_at, e.work_item_id limit 3) x;
    end if;
    for n in select x.* from public.notifications x where x.recipient_id = p_membership and x.read_at is null and x.created_at > p_now - interval '24 hours'
        and x.created_at <= p_now and coalesce(x.kind, '') not in ('developer.error', 'calendar.tomorrow') order by x.created_at desc, x.id limit 100 loop
      if app_private.notification_topic(n) = 'deadlines' or not app_private.alert_on(p_membership, app_private.notification_topic(n), 'email') then continue; end if;
      detail := app_private.notification_detail(n, app_private.notification_row(n));
      if detail is null or detail->>'path' = any(seen) then continue; end if;
      if detail->>'path' ~ '/[0-9a-f-]{36}' then seen := seen || (detail->>'path'); end if;
      total := total + 1;
      if total <= 6 then
        updates := updates || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('headline', detail->'headline', 'title', left(detail->>'title', 120), 'path', detail->'path')));
      end if;
    end loop;
  exception when others then
    raise warning using message = 'email_daily_content_failed', detail = sqlstate;
  end;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(nullif(claims, '')::jsonb->>'sub', ''), true);
  perform set_config('request.jwt.claim.role', coalesce(nullif(claims, '')::jsonb->>'role', 'service_role'), true);
  more := greatest(total - 6, 0);
  if work is null and events is null and total = 0 and days is null then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object('type', 'daily_summary', 'path', '', 'date', p_day, 'late', coalesce(late, 0), 'due', coalesce(due, 0),
    'updates', updates, 'more', more, 'work', work, 'events', events, 'daysToEvent', days));
end;
$$;

-- The Monday email for heads (their committees) and PMs (every committee). p_day is the Sunday before, as in weekly_digest.
create function app_private.email_heads_content(p_membership uuid, p_term uuid, p_day date, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare today date := p_day + 1; everyone boolean; units uuid[]; names text; out jsonb; own jsonb; ok integer; claims text := current_setting('request.jwt.claims', true);
begin
  if (p_now at time zone 'Asia/Manila')::date - p_day > 1 then return null; end if;
  own := app_private.email_reminder_content_v2_before_portal('weekly_digest', '{}'::jsonb, p_membership, p_term, p_day, p_now);
  begin
    perform app_private.telegram_as_member(p_membership);
    everyone := app_private.full_admin(p_term);
    select array_agg(u.id), string_agg(u.name, ' and ' order by u.name) into units, names from public.org_units u
      where u.term_id = p_term and u.archived_at is null and (everyone or coalesce(public.has_capability(p_term, 'committee.manage', u.id), false));
    if units is not null then
      ok := app_private.telegram_ok_count(p_term, p_membership);
      with open_tasks as materialized (
        select w.id, w.lead_unit_id, case when w.classification = 'ordinary' then left(w.title, 120) else 'A private task' end title, app_private.work_due_day(w) as day,
          not exists(select 1 from public.term_memberships tm where tm.member_id = t.assignee_id and tm.term_id = p_term and tm.status = 'active' and tm.ends_at > statement_timestamp()) unassigned
        from public.tasks t join public.work_items w on w.id = t.work_item_id
        where t.term_id = p_term and w.archived_at is null and t.workflow_state not in ('done', 'cancelled')
          and (w.lead_unit_id = any(units) or t.assigned_unit_id = any(units)) and public.can_access_work(w.id, 'detail')),
      counts as (select count(*) filter (where day between today and today + 6) due, count(*) filter (where day < today) late,
          count(*) filter (where day is null) undated, count(*) filter (where unassigned) unassigned from open_tasks)
      select case when c.due + c.late + c.undated + c.unassigned + ok > 0 then jsonb_strip_nulls(jsonb_build_object('type', 'heads_monday', 'date', today,
          'path', case when everyone then 'committees' else 'committee' end, 'scope', case when everyone then 'all' else 'committee' end,
          'name', case when not everyone then left(names, 100) end, 'due', c.due, 'late', c.late, 'undated', c.undated, 'unassigned', c.unassigned, 'ok', ok,
          'done', (select count(distinct r.work_item_id) from public.task_revisions r join public.work_items w on w.id = r.work_item_id
            where w.term_id = p_term and r.state = 'done' and r.recorded_at > p_now - interval '7 days' and (w.lead_unit_id = any(units) or r.assigned_unit_id = any(units))),
          'lateWork', (select jsonb_agg(jsonb_build_object('title', x.title, 'due', x.day, 'path', 'tasks/' || x.id) order by x.day, x.id)
            from (select * from open_tasks where day < today order by day, id limit 4) x),
          'committees', case when everyone then (select jsonb_agg(jsonb_build_object('name', x.name, 'late', x.late, 'due', x.due) order by x.late desc, x.due desc, x.name)
            from (select left(u.name, 60) name, count(*) filter (where o.day < today) late, count(*) filter (where o.day between today and today + 6) due
              from open_tasks o join public.org_units u on u.id = o.lead_unit_id group by u.id, u.name
              having count(*) filter (where o.day <= today + 6) > 0 order by 2 desc, 3 desc, 1 limit 8) x) end)) end
        into out from counts c;
    end if;
  exception when others then
    out := null;
    raise warning using message = 'email_heads_content_failed', detail = sqlstate;
  end;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(nullif(claims, '')::jsonb->>'sub', ''), true);
  perform set_config('request.jwt.claim.role', coalesce(nullif(claims, '')::jsonb->>'role', 'service_role'), true);
  if out is null then return null; end if;
  return out || jsonb_strip_nulls(jsonb_build_object('mineDue', own->'dueThisWeek', 'mineLate', own->'overdue', 'meetings', own->'meetings'));
end;
$$;

create or replace function app_private.email_reminder_content_v2(p_kind text, p_payload jsonb, p_membership uuid, p_term uuid, p_day date, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare n public.notifications; row_ jsonb; detail jsonb; claims text;
begin
  if p_kind is null or p_membership is null or p_term is null or p_day is null or p_now is null
    or not app_private.alert_email_allowed(p_membership, p_kind) then return null; end if;
  if p_kind = 'test' then
    return case when (p_now at time zone 'Asia/Manila')::date - p_day <= 1 then jsonb_build_object('type', 'test', 'path', 'account#alerts') end;
  elsif p_kind = 'daily_summary' then return app_private.email_daily_content(p_membership, p_term, p_day, p_now);
  elsif p_kind = 'heads_monday' then return app_private.email_heads_content(p_membership, p_term, p_day, p_now);
  elsif p_kind is distinct from 'portal_update' then
    return app_private.email_reminder_content_v2_before_portal(p_kind, p_payload, p_membership, p_term, p_day, p_now);
  end if;
  if coalesce(p_payload->>'notificationId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  select * into n from public.notifications where id = (p_payload->>'notificationId')::uuid and recipient_id = p_membership;
  if n.id is null or n.read_at is not null or n.created_at <= p_now - interval '24 hours'
    or not app_private.alert_on(p_membership, app_private.notification_topic(n), 'email') then return null; end if;
  -- Rendered as the member, so the same live access checks as the bell apply; the caller's claims come back after.
  claims := current_setting('request.jwt.claims', true);
  begin
    perform app_private.telegram_as_member(p_membership);
    row_ := app_private.notification_row(n);
    detail := app_private.notification_detail(n, row_);
  exception when others then row_ := null; detail := null;
  end;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(nullif(claims, '')::jsonb->>'sub', ''), true);
  perform set_config('request.jwt.claim.role', coalesce(nullif(claims, '')::jsonb->>'role', 'service_role'), true);
  if row_ is null or detail is null or (row_->>'read')::boolean then return null; end if;
  return jsonb_build_object('type', 'portal_update') || detail;
end;
$$;

-- ---------- Email queue ----------

-- Unchanged, except that it asks email_reminder_content_v2, so timing and topic switches decide what is queued.
create or replace function app_private.email_enqueue_reminders(p_term_id uuid, p_now timestamp with time zone, p_limit integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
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
    with recipients as materialized(
      select pr.membership_id,pr.generation,pr.email_hash from app_private.email_digest_preferences pr
        join public.term_memberships tm on tm.id=pr.membership_id
      where tm.term_id=p_term_id and pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
        and pr.email_hash=encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id),'UTF8')),'hex')
        and not exists(select 1 from public.notification_preferences np where np.membership_id=pr.membership_id and np.mode='mute')),
    dated as materialized(
      select w.*,coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) due,coalesce(w.due_on::text,w.due_at::text) deadline
      from public.work_items w
      where w.term_id=p_term_id and w.archived_at is null and w.kind in ('task','deliverable')
        and coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date) in (day,day+2,day-1,day-2,day-3,day-4,day-5,day-6,day-7)),
    work as(
      select r.membership_id,r.generation,r.email_hash,
        dated.kind||case when dated.due<day then '_overdue' else '_due_soon' end kind,
        'work:'||dated.id||':'||dated.deadline||':'||case when dated.due<day then 'overdue' else 'due_'||(dated.due-day) end reminder_key,
        jsonb_build_object('workItemId',dated.id,'deadline',dated.deadline) payload
      from dated cross join lateral(select app_private.notification_assignee(w) assignee
          from public.work_items w where w.id=dated.id) owner
        join recipients r on r.membership_id=owner.assignee),
    approvals as(
      select r.membership_id,r.generation,r.email_hash,'approval_waiting'::text kind,'approval:'||aa.id reminder_key,
        jsonb_build_object('assignmentId',aa.id) payload
      from public.approval_assignments aa join recipients r on r.membership_id=aa.reviewer_id
      where aa.term_id=p_term_id and aa.assigned_at<=p_now-interval '24 hours' and aa.expires_at>p_now
        and not exists(select 1 from public.approval_decisions dd where dd.assignment_id=aa.id)),
    bulletins as materialized(
      select pc.work_item_id,app_private.bulletin_material_revision(pc.work_item_id,v.version,v.definition) material
      from public.presentation_controls pc
        cross join lateral(select pv.version,pv.definition from public.presentation_versions pv where pv.control_id=pc.work_item_id
          order by pv.version desc limit 1) v
      where pc.term_id=p_term_id and pc.kind='bulletin' and v.definition->>'requiredAck'='true'),
    announcements as(
      select r.membership_id,r.generation,r.email_hash,'announcement_unacknowledged'::text kind,
        'announcement:'||b.work_item_id||':'||b.material reminder_key,
        jsonb_build_object('announcementId',b.work_item_id,'materialRevisionId',b.material) payload
      from bulletins b cross join recipients r where b.material is not null),
    events as(
      select r.membership_id,r.generation,r.email_hash,'event_countdown'::text kind,
        'event:'||t.id||':'||to_char(t.event_date,'YYYY-MM-DD')||':'||(t.event_date-day) reminder_key,
        jsonb_build_object('eventDate',t.event_date,'days',t.event_date-day) payload
      from public.terms t cross join recipients r where t.id=p_term_id and t.state='active' and t.event_date-day in (30,14,7,1))
    select s.* from (select * from work union all select * from approvals union all select * from announcements
      union all select * from events) s
    where not exists(select 1 from app_private.email_digest_jobs j where j.membership_id=s.membership_id and j.reminder_key=s.reminder_key)
    order by s.reminder_key,s.membership_id
  loop
    exit when n>=p_limit;
    if app_private.email_reminder_content_v2(candidate.kind,candidate.payload,candidate.membership_id,p_term_id,day,p_now) is null then
      continue;
    end if;
    insert into app_private.email_digest_jobs(term_id,membership_id,generation,email_hash,digest_day,next_at,kind,reminder_key,payload)
      values(p_term_id,candidate.membership_id,candidate.generation,candidate.email_hash,day,p_now,candidate.kind,
        candidate.reminder_key,candidate.payload)
      on conflict(membership_id,reminder_key) do nothing;
    get diagnostics added=row_count;
    n:=n+added;
  end loop;
  return n;
end;
$function$;

-- Mondays 08:00-09:00 Manila, one per person per week: the heads' version when there is one, otherwise their own week.
create or replace function app_private.email_enqueue_weekly(p_term_id uuid, p_now timestamp with time zone, p_limit integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
declare a app_private.email_sender_approvals; local_at timestamp:=p_now at time zone 'Asia/Manila'; day date; candidate record;
  added integer; n integer:=0; week_key text; kind text;
begin
  if p_term_id is null or p_now is null or not isfinite(p_now) or p_limit is null or p_limit<1 or p_limit>100 then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  -- Sent Monday 08:00-09:00 Manila. The content covers the week starting today, so it is built from the day before
  -- (the content function counts p_day+1 .. p_day+7).
  if extract(isodow from local_at::date)<>1 or local_at::time<time '08:00' or local_at::time>=time '09:00' then return 0; end if;
  day:=local_at::date-1;
  select * into a from app_private.email_sender_approvals where term_id=p_term_id;
  if not found or not app_private.email_approval_live(a,p_now) or app_private.email_quota_blocked(a,p_now) then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('email-reminders:'||p_term_id,0));
  week_key:='weekly:'||to_char(day+1,'IYYY-"W"IW');
  for candidate in
    select pr.membership_id,pr.generation,pr.email_hash from app_private.email_digest_preferences pr
      join public.term_memberships tm on tm.id=pr.membership_id
    where tm.term_id=p_term_id and pr.opted_at is not null and pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
      and pr.email_hash=encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id),'UTF8')),'hex')
      and not exists(select 1 from public.notification_preferences np where np.membership_id=pr.membership_id and np.mode='mute')
      and not exists(select 1 from app_private.email_digest_jobs j where j.membership_id=pr.membership_id and j.reminder_key=week_key)
    order by pr.membership_id
  loop
    exit when n>=p_limit;
    kind:=case when app_private.email_reminder_content_v2('heads_monday','{}'::jsonb,candidate.membership_id,p_term_id,day,p_now) is not null then 'heads_monday'
      when app_private.email_reminder_content_v2('weekly_digest','{}'::jsonb,candidate.membership_id,p_term_id,day,p_now) is not null then 'weekly_digest' end;
    if kind is null then continue; end if;
    insert into app_private.email_digest_jobs(term_id,membership_id,generation,email_hash,digest_day,next_at,kind,reminder_key,payload)
      values(p_term_id,candidate.membership_id,candidate.generation,candidate.email_hash,day,p_now,kind,week_key,'{}'::jsonb)
      on conflict(membership_id,reminder_key) do nothing;
    get diagnostics added=row_count;
    n:=n+added;
  end loop;
  return n;
end;
$function$;

-- The morning summary, 08:00-11:00 Manila, once a day.
create function app_private.email_enqueue_daily(p_term_id uuid, p_now timestamptz, p_limit integer) returns integer
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare a app_private.email_sender_approvals; local_at timestamp := p_now at time zone 'Asia/Manila'; day date := local_at::date; candidate record; added integer; n integer := 0;
begin
  if local_at::time < time '08:00' or local_at::time >= time '11:00' then return 0; end if;
  select * into a from app_private.email_sender_approvals where term_id = p_term_id;
  if not found or not app_private.email_approval_live(a, p_now) or app_private.email_quota_blocked(a, p_now) then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('email-reminders:' || p_term_id, 0));
  for candidate in
    select pr.membership_id, pr.generation, pr.email_hash from app_private.email_digest_preferences pr join public.term_memberships tm on tm.id = pr.membership_id
    where tm.term_id = p_term_id and pr.opted_at is not null and pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
      and pr.email_hash = encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id), 'UTF8')), 'hex')
      and app_private.alert_email_allowed(pr.membership_id, 'daily_summary')
      and not exists(select 1 from app_private.email_digest_jobs j where j.membership_id = pr.membership_id and j.reminder_key = 'daily:' || day)
    order by pr.membership_id
  loop
    exit when n >= p_limit;
    if app_private.email_reminder_content_v2('daily_summary', '{}'::jsonb, candidate.membership_id, p_term_id, day, p_now) is null then continue; end if;
    insert into app_private.email_digest_jobs(term_id, membership_id, generation, email_hash, digest_day, next_at, kind, reminder_key, payload)
      values (p_term_id, candidate.membership_id, candidate.generation, candidate.email_hash, day, p_now, 'daily_summary', 'daily:' || day, '{}'::jsonb)
      on conflict (membership_id, reminder_key) do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end;
$$;

-- One portal_update email per unread notification of the last 24 hours that no other email covers. At most one per item, kind
-- and day; an approval or a send-back is always its own email.
create or replace function app_private.email_enqueue_portal(p_term_id uuid, p_now timestamptz, p_limit integer) returns integer
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare a app_private.email_sender_approvals; day date; local_time time; candidate record; added integer; n integer := 0;
begin
  if p_term_id is null or p_now is null or not isfinite(p_now) or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  select * into a from app_private.email_sender_approvals where term_id = p_term_id;
  if not found or not app_private.email_approval_live(a, p_now) or app_private.email_quota_blocked(a, p_now) then return 0; end if;
  day := (p_now at time zone 'Asia/Manila')::date;
  local_time := (p_now at time zone 'Asia/Manila')::time;
  if local_time < time '08:00' or local_time >= time '20:00' then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('email-reminders:' || p_term_id, 0));
  for candidate in
    select x.*, case when x.target_kind in ('portal', 'request') then 'note:' || x.target_id || ':' || coalesce(x.kind, x.target_kind) || ':' || day
        when x.topic = 'answers' then 'answer:' || x.job_id else 'note:' || x.target_id || ':' || x.topic || ':' || day end reminder_key
    from (select pr.membership_id, pr.generation, pr.email_hash, nt.id notification_id, nt.created_at, nt.target_kind, nt.target_id, nt.kind, nt.job_id, app_private.notification_topic(nt) topic
      from app_private.email_digest_preferences pr
        join public.term_memberships tm on tm.id = pr.membership_id and tm.term_id = p_term_id
        join public.members m on m.id = tm.member_id
        join public.notifications nt on nt.recipient_id = pr.membership_id and nt.read_at is null
          and nt.created_at > p_now - interval '24 hours' and nt.created_at >= pr.opted_at
        left join public.outbox_jobs j on j.id = nt.job_id
      where pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
        and pr.email_hash = encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id), 'UTF8')), 'hex')
        and app_private.alert_mode(pr.membership_id) = 'immediate' and coalesce(nt.kind, '') <> 'developer.error'
        -- Handovers already arrive as portal notifications, and nobody is emailed about what they did.
        and nt.target_kind <> 'handoff' and (nt.target_kind in ('portal', 'request') or j.created_by is null or j.created_by is distinct from m.auth_user_id)) x
    where not (x.target_kind in ('task', 'deliverable') and x.topic in ('assigned', 'deadlines'))
      and app_private.alert_on(x.membership_id, x.topic, 'email')
    order by x.created_at, x.notification_id
  loop
    exit when n >= p_limit;
    if exists(select 1 from app_private.email_digest_jobs x where x.membership_id = candidate.membership_id and x.reminder_key = candidate.reminder_key) then continue; end if;
    if app_private.email_reminder_content_v2('portal_update', jsonb_build_object('notificationId', candidate.notification_id),
      candidate.membership_id, p_term_id, day, p_now) is null then continue; end if;
    insert into app_private.email_digest_jobs(term_id, membership_id, generation, email_hash, digest_day, next_at, kind, reminder_key, payload)
      values (p_term_id, candidate.membership_id, candidate.generation, candidate.email_hash, day, p_now, 'portal_update', candidate.reminder_key,
        jsonb_build_object('notificationId', candidate.notification_id))
      on conflict (membership_id, reminder_key) do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end;
$$;

create or replace function public.enqueue_notification_reminders(p_limit integer default 100) returns integer
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare n integer; term uuid;
begin
  n := app_private.enqueue_notification_reminders_before_portal(p_limit);
  begin
    n := n + app_private.notify_events_tomorrow(statement_timestamp());
  exception when others then
    raise warning using message = 'event_tomorrow_failed', detail = sqlstate;
  end;
  for term in select s.term_id from app_private.email_sender_approvals s where s.revoked_at is null order by s.term_id loop
    begin
      n := n + app_private.email_enqueue_portal(term, statement_timestamp(), p_limit);
    exception when others then
      raise warning using message = 'email_portal_enqueue_failed', detail = sqlstate;
    end;
    begin
      n := n + app_private.email_enqueue_daily(term, statement_timestamp(), p_limit);
    exception when others then
      raise warning using message = 'email_daily_enqueue_failed', detail = sqlstate;
    end;
  end loop;
  return n;
end;
$$;

-- ---------- Settings ----------

create function app_private.alert_member(p_term_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare m uuid := public.current_term_membership(p_term_id);
begin
  if m is null or not public.has_capability(p_term_id, 'workspace.read') then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  return m;
end;
$$;

-- Every topic and channel that has a switch.
create function app_private.alert_switches() returns table(topic text, channel text, place integer)
language sql immutable set search_path = '' as $$
  select t.topic, c.channel, t.place::integer from unnest(array['assigned', 'deadlines', 'reviews', 'requests', 'handoffs', 'answers', 'comments', 'changes', 'helping',
      'announcements', 'calendar', 'team', 'feature_requests', 'developer', 'daily', 'weekly']) with ordinality t(topic, place)
    cross join (values ('email'), ('telegram'), ('device')) c(channel) where c.channel <> 'device' or t.topic not in ('daily', 'weekly')
$$;

create function app_private.alert_preset_value(p_preset text, p_topic text, p_channel text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_preset when 'needs_me' then p_topic in ('assigned', 'deadlines', 'reviews', 'requests', 'handoffs', 'answers', 'comments', 'team', 'developer')
    when 'everything' then p_topic <> 'daily' or p_channel = 'telegram' when 'daily' then p_topic <> 'weekly' end
$$;

create function app_private.alert_settings_json(p_membership uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare current_mode text := app_private.alert_mode(p_membership); dev boolean := app_private.feature_request_is_developer(p_membership); topics jsonb; preset text; term uuid;
begin
  select tm.term_id into term from public.term_memberships tm where tm.id = p_membership;
  select jsonb_agg(x.t order by x.place) into topics from (select s.place, jsonb_build_object('topic', s.topic, 'email', null, 'telegram', null, 'device', null)
      || jsonb_object_agg(s.channel, app_private.alert_on(p_membership, s.topic, s.channel)) t
    from app_private.alert_switches() s where s.topic <> 'developer' or dev group by s.topic, s.place) x;
  select p.name into preset from (values ('needs_me', 'immediate'), ('everything', 'immediate'), ('daily', 'digest')) p(name, mode)
    where p.mode = current_mode and not exists(select 1 from app_private.alert_switches() s where (s.topic <> 'developer' or dev)
      and app_private.alert_on(p_membership, s.topic, s.channel) is distinct from app_private.alert_preset_value(p.name, s.topic, s.channel)) limit 1;
  return jsonb_build_object('preset', preset,
    'timing', case current_mode when 'mute' then 'off' when 'immediate' then 'now'
      else case when app_private.alert_on(p_membership, 'daily', 'email') or app_private.alert_on(p_membership, 'daily', 'telegram') then 'morning' else 'week' end end,
    'leads', app_private.full_admin(term) or exists(select 1 from public.org_units u where u.term_id = term and u.archived_at is null and coalesce(public.has_capability(term, 'committee.manage', u.id), false)),
    'topics', topics);
end;
$$;

create function app_private.alert_write_mode(p_membership uuid, p_mode text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_preferences as p(membership_id, mode) values (p_membership, p_mode)
  on conflict (membership_id) do update set mode = excluded.mode, version = p.version + 1, updated_at = statement_timestamp() where p.mode is distinct from excluded.mode
$$;

create function app_private.alert_write(p_membership uuid, p_topic text, p_channel text, p_enabled boolean) returns void
language sql security definer set search_path = '' as $$
  insert into app_private.notification_kind_preferences as p(membership_id, kind_group, channel, enabled) values (p_membership, p_topic, p_channel, p_enabled)
  on conflict (membership_id, kind_group, channel) do update set enabled = excluded.enabled, updated_at = statement_timestamp() where p.enabled is distinct from excluded.enabled
$$;

create function public.read_alert_settings(p_term_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.alert_settings_json(app_private.alert_member(p_term_id))
$$;

create function public.set_alert_preset(p_term_id uuid, p_preset text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := app_private.alert_member(p_term_id);
begin
  if p_preset is null or p_preset not in ('needs_me', 'everything', 'daily') then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('notification_preference:' || m, 0));
  perform app_private.alert_write_mode(m, case p_preset when 'daily' then 'digest' else 'immediate' end);
  perform app_private.alert_write(m, s.topic, s.channel, app_private.alert_preset_value(p_preset, s.topic, s.channel)) from app_private.alert_switches() s;
  return app_private.alert_settings_json(m);
end;
$$;

create function public.set_alert_timing(p_term_id uuid, p_timing text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := app_private.alert_member(p_term_id);
begin
  if p_timing is null or p_timing not in ('now', 'morning', 'week', 'off') then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('notification_preference:' || m, 0));
  perform app_private.alert_write_mode(m, case p_timing when 'now' then 'immediate' when 'off' then 'mute' else 'digest' end);
  if p_timing <> 'off' then
    perform app_private.alert_write(m, 'daily', 'email', p_timing = 'morning');
    perform app_private.alert_write(m, 'daily', 'telegram', p_timing <> 'week');
  end if;
  if p_timing = 'week' then
    perform app_private.alert_write(m, 'weekly', 'email', true);
    perform app_private.alert_write(m, 'weekly', 'telegram', true);
  end if;
  return app_private.alert_settings_json(m);
end;
$$;

create function public.set_alert_topics(p_term_id uuid, p_topics text[], p_channel text, p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := app_private.alert_member(p_term_id);
begin
  if p_enabled is null or p_topics is null or cardinality(p_topics) not between 1 and 16 or exists(select 1 from unnest(p_topics) t(topic)
      where not exists(select 1 from app_private.alert_switches() s where s.topic = t.topic and s.channel = p_channel)
        or (t.topic = 'developer' and not app_private.feature_request_is_developer(m))) then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform app_private.alert_write(m, t.topic, p_channel, p_enabled) from (select distinct unnest(p_topics) topic) t;
  return app_private.alert_settings_json(m);
end;
$$;

-- Queues one test email to the caller's own confirmed address. One every 10 minutes and three a day.
create function public.send_test_email(p_term_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := app_private.alert_member(p_term_id); a app_private.email_sender_approvals; prefs app_private.email_digest_preferences; address_hash text;
  now_ timestamptz := statement_timestamp(); local_at timestamp := now_ at time zone 'Asia/Manila';
begin
  perform pg_advisory_xact_lock(hashtextextended('email-preference:' || m, 0));
  select * into a from app_private.email_sender_approvals where term_id = p_term_id;
  select * into prefs from app_private.email_digest_preferences where membership_id = m;
  address_hash := encode(sha256(convert_to(app_private.email_current_school_address(m), 'UTF8')), 'hex');
  if a.term_id is null or not app_private.email_approval_live(a, now_) or app_private.email_quota_blocked(a, now_)
    or address_hash is null or prefs.email_hash is distinct from address_hash or prefs.bounced_hash = address_hash then
    raise exception using errcode = '55000', message = 'command_dependency_blocked'; end if;
  if (select count(*) >= 3 or coalesce(max(substr(j.reminder_key, 6)::bigint) > extract(epoch from now_)::bigint - 600, false) from app_private.email_digest_jobs j
      where j.membership_id = m and j.kind = 'test' and substr(j.reminder_key, 6)::bigint > extract(epoch from now_)::bigint - 86400) then
    raise exception using errcode = '22023', message = 'command_quota_limit'; end if;
  insert into app_private.email_digest_jobs(term_id, membership_id, generation, email_hash, digest_day, next_at, kind, reminder_key, payload)
    values (p_term_id, m, prefs.generation, address_hash, local_at::date, now_, 'test', 'test:' || extract(epoch from now_)::bigint, '{}'::jsonb);
  return jsonb_build_object('queued', true, 'today', local_at::time < time '19:45');
end;
$$;

-- The older switches, still used by pages opened before the update: on when any channel is on, and a change covers every channel.
create or replace function app_private.notification_kind_enabled(p_membership uuid, p_group text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.alert_on(p_membership, p_group, 'email') or app_private.alert_on(p_membership, p_group, 'telegram') or app_private.alert_on(p_membership, p_group, 'device')
$$;
create or replace function public.set_notification_kind(p_term_id uuid, p_group text, p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := app_private.alert_member(p_term_id);
begin
  if p_enabled is null or p_group is null or p_group not in ('requests', 'reviews', 'handoffs', 'announcements', 'feature_requests', 'developer')
    or (p_group = 'developer' and not app_private.feature_request_is_developer(m)) then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform app_private.alert_write(m, p_group, c.channel, p_enabled) from (values ('email'), ('telegram'), ('device')) c(channel);
  return jsonb_build_object('group', p_group, 'enabled', p_enabled);
end;
$$;
drop function app_private.notification_group_of(public.notifications);
drop function app_private.notification_kind_group(text);

-- ---------- Grants ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where (p.pronamespace = 'app_private'::regnamespace and p.proname in ('notification_topic', 'task_review_answer', 'alert_mode',
      'alert_default', 'alert_on', 'alert_email_allowed', 'notification_detail', 'notification_detail_before_answers', 'portal_notification_row', 'portal_notification_row_before_calendar',
      'event_when', 'event_first_day', 'event_href', 'event_people', 'notify_event_change', 'notify_events_tomorrow', 'notify_new_role', 'notify_helpers', 'push_message', 'telegram_sources',
      'telegram_day_items', 'telegram_day_items_due', 'telegram_week_summary', 'telegram_week_counts', 'email_daily_content', 'email_heads_content', 'email_reminder_content_v2',
      'email_enqueue_reminders', 'email_enqueue_weekly', 'email_enqueue_daily', 'email_enqueue_portal', 'alert_member', 'alert_switches', 'alert_preset_value', 'alert_settings_json',
      'alert_write_mode', 'alert_write', 'notification_kind_enabled'))
    or (p.pronamespace = 'public'::regnamespace and p.proname in ('enqueue_notification_reminders', 'read_alert_settings', 'set_alert_preset', 'set_alert_timing', 'set_alert_topics',
      'send_test_email', 'set_notification_kind'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function public.read_alert_settings(uuid), public.set_alert_preset(uuid, text), public.set_alert_timing(uuid, text),
  public.set_alert_topics(uuid, text[], text, boolean), public.send_test_email(uuid), public.set_notification_kind(uuid, text, boolean) to authenticated;
grant execute on function public.enqueue_notification_reminders(integer) to service_role;

do $$
begin
  if not app_private.disposition_catalog_current() then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed'; end if;
end $$;

commit;

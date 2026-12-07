-- Notifications beyond work items (owner request, 2026-12-08): "Make sure notifications are connected to
-- that. Ensure the notifications feature exists all across the portal, like requests, etc."
--
-- Before this, public.notifications could only point at a work item through an outbox job (target_kind
-- task, deliverable, request, agreement, handoff, mention), and Telegram and email only carried tasks and
-- deliverables. This migration adds one generic kind of in-app notification and carries it, and request
-- updates, to every channel the person already uses.
--
-- Portal notifications (target_kind 'portal'): no outbox job. Each row stores its kind (for example
-- 'developer.report', 'feature.status', 'announcement', 'review.waiting', 'handoff.proposed'), a target id,
-- and a small payload {title, body, href} written by app_private.notify at the moment of the event, for that
-- one recipient. dedupe_key (unique per recipient) makes repeated events idempotent. The projection
-- (app_private.portal_notification_row) still checks live access on every read: the recipient must be the
-- caller's current membership, a task or deliverable link must still be open to them, an announcement must
-- still be visible, feature request updates only reach the requester, developer kinds only developers, and
-- handoff kinds only the handoff's sender or receiver.
--
-- Request updates (target_kind 'request', unchanged routing) now carry a label that says what happened
-- ("Changes asked on your request", "A request needs your review", ...) and the request title when the
-- request is ordinary.
--
-- Channels, all within the existing settings:
--   in-app    every kind (read_notification_groups, unchanged shape plus kind/subject).
--   device    push_message renders portal and request rows. The existing "Right away" rule applies.
--   Telegram  telegram_sources adds unread portal and request notifications of the last 3 days with the
--             person's alert timing (right away, daily digest, off); telegram_job_items renders them as
--             'update' items (headline, title, Open link) as the member, so the same access checks apply.
--   email     new kind 'portal_update': one email per update (at most one per target, kind and day), only
--             for people with email reminders on and timing "Right away", 08:00-20:00 Manila. New error
--             groups are never emailed (they can be many); they stay in-app, device and Telegram.
--
-- Per-kind switches. app_private.notification_kind_preferences holds what a person turned off, by group:
-- requests, reviews, handoffs, announcements, feature_requests, developer. Off means no email, Telegram or
-- device alert for that group; it still shows under the bell (the same rule as alert timing "Off").
-- public.read_notification_kinds / set_notification_kind back the switches in Settings > Alerts.
begin;

-- ---------- table changes ----------

alter table public.notifications alter column job_id drop not null;
alter table public.notifications
  add column kind text constraint notifications_kind_check check (kind is null or kind ~ '^[a-z_]{2,20}([.][a-z_]{2,30})?$'),
  add column payload jsonb constraint notifications_payload_check check (payload is null or (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 2048)),
  add column dedupe_key text constraint notifications_dedupe_key_check check (dedupe_key is null or length(dedupe_key) between 1 and 200);
alter table public.notifications drop constraint notifications_target_kind_check;
alter table public.notifications add constraint notifications_target_kind_check
  check (target_kind in ('task', 'deliverable', 'request', 'agreement', 'handoff', 'mention', 'portal'));
alter table public.notifications add constraint notifications_portal_shape
  check ((target_kind = 'portal') = (job_id is null) and (target_kind = 'portal') = (kind is not null and payload is not null));
create unique index notifications_dedupe on public.notifications(recipient_id, dedupe_key) where dedupe_key is not null;

alter table app_private.email_digest_jobs drop constraint email_digest_jobs_kind_check;
alter table app_private.email_digest_jobs add constraint email_digest_jobs_kind_check check (kind in ('digest', 'task_due_soon', 'task_overdue',
  'deliverable_due_soon', 'deliverable_overdue', 'approval_waiting', 'announcement_unacknowledged', 'event_countdown', 'welcome',
  'nudge_sign_in', 'nudge_install', 'nudge_tutorial', 'nudge_reminders', 'weekly_digest', 'work_assigned', 'portal_update'));

create table app_private.notification_kind_preferences (
  membership_id uuid not null references public.term_memberships(id),
  kind_group text not null check (kind_group in ('requests', 'reviews', 'handoffs', 'announcements', 'feature_requests', 'developer')),
  enabled boolean not null,
  updated_at timestamptz not null default statement_timestamp(),
  primary key (membership_id, kind_group)
);
alter table app_private.notification_kind_preferences enable row level security;
alter table app_private.notification_kind_preferences force row level security;
revoke all on app_private.notification_kind_preferences from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.notification_kind_preferences
  for each row execute function app_private.turnover_frozen_guard();

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
values ('app_private.notification_kind_preferences', 'privacy', 'term', array['membership_id', 'kind_group'],
  'select app_private.disposition_key(''app_private.notification_kind_preferences'',array[x.membership_id::text,x.kind_group]) target_hash,
    ''privacy'' category,null::uuid root_id,app_private.retention_is_held($1,''privacy'',null::uuid,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.notification_kind_preferences x
    join public.term_memberships m on m.id=x.membership_id where m.term_id=$1',
  app_private.disposition_structure('app_private.notification_kind_preferences'), false);
update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
where source_key in ('public.notifications', 'app_private.email_digest_jobs');

-- ---------- kinds, groups and switches ----------

create function app_private.notification_kind_group(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case split_part(coalesce(p_kind, ''), '.', 1)
    when 'developer' then 'developer' when 'feature' then 'feature_requests' when 'announcement' then 'announcements'
    when 'review' then 'reviews' when 'handoff' then 'handoffs' when 'request' then 'requests' else 'work' end
$$;

-- The switch group of a stored notification; 'work' (tasks, deliverables, mentions) has no switch here.
create function app_private.notification_group_of(n public.notifications) returns text
language sql immutable set search_path = '' as $$
  select case n.target_kind when 'portal' then app_private.notification_kind_group(n.kind) when 'request' then 'requests'
    when 'handoff' then 'handoffs' else 'work' end
$$;

create function app_private.notification_kind_enabled(p_membership uuid, p_group text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists(select 1 from app_private.notification_kind_preferences p
    where p.membership_id = p_membership and p.kind_group = p_group and not p.enabled)
$$;

-- Records one in-app notification for one person. Never raises: a notification must not undo the change
-- that caused it. p_recipient is a term membership; inactive or non-core memberships get nothing.
create function app_private.notify(p_recipient uuid, p_kind text, p_target uuid, p_title text, p_body text, p_href text,
  p_dedupe text default null, p_actionable boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_recipient is null or p_target is null or p_href is null or p_href !~ '^/[A-Za-z0-9/_?=-]{0,199}$' or nullif(btrim(p_title), '') is null then
    return false; end if;
  if not exists(select 1 from public.term_memberships tm join public.members m on m.id = tm.member_id
      where tm.id = p_recipient and tm.membership_kind = 'core' and tm.status = 'active' and tm.ends_at > statement_timestamp()
        and m.account_state in ('invited', 'active')) then return false; end if;
  insert into public.notifications(job_id, recipient_id, target_kind, target_id, kind, payload, dedupe_key)
  values (null, p_recipient, 'portal', p_target, p_kind,
    jsonb_build_object('title', left(regexp_replace(btrim(p_title), '[[:cntrl:]]+', ' ', 'g'), 120),
      'body', left(regexp_replace(btrim(coalesce(p_body, '')), '[[:cntrl:]]+', ' ', 'g'), 240), 'href', p_href,
      'actionable', coalesce(p_actionable, false)),
    left(p_dedupe, 200))
  on conflict (recipient_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics n = row_count;
  return n > 0;
exception when others then
  raise warning using message = 'portal_notification_failed', detail = sqlstate;
  return false;
end;
$$;

-- The same, by member id in a term.
create function app_private.notify_member(p_term uuid, p_member uuid, p_kind text, p_target uuid, p_title text, p_body text,
  p_href text, p_dedupe text default null, p_actionable boolean default false) returns boolean
language sql security definer set search_path = '' as $$
  select coalesce((select app_private.notify(tm.id, p_kind, p_target, p_title, p_body, p_href, p_dedupe, p_actionable)
    from public.term_memberships tm where tm.term_id = p_term and tm.member_id = p_member and tm.membership_kind = 'core'
      and tm.status = 'active' and tm.ends_at > statement_timestamp() order by tm.joined_at desc limit 1), false)
$$;

-- ---------- in-app projection ----------

create function app_private.portal_notification_row(n public.notifications) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare tm public.term_memberships; href text := n.payload->>'href'; h public.handoffs;
begin
  select * into tm from public.term_memberships where id = n.recipient_id;
  if tm.id is null or public.current_term_membership(tm.term_id) is distinct from n.recipient_id then return null; end if;
  if href ~ '^/(tasks|deliverables)/[0-9a-f-]{36}$' and not coalesce(public.can_access_work(split_part(href, '/', 3)::uuid, 'detail'), false) then
    return null; end if;
  if n.kind like 'developer.%' and not app_private.feature_request_is_developer(n.recipient_id) then return null; end if;
  if n.kind like 'feature.%' and not exists(select 1 from app_private.feature_requests r where r.id = n.target_id and r.requester_id = n.recipient_id) then
    return null; end if;
  if n.kind = 'announcement' and not exists(select 1 from app_private.visible_announcements(tm.term_id, n.target_id)) then return null; end if;
  if n.kind like 'handoff.%' then
    select * into h from public.handoffs where id = n.target_id;
    if h.id is null or not app_private.handoff_visible(h) then return null; end if;
  end if;
  return jsonb_build_object('id', n.id, 'version', n.version, 'kind', n.kind, 'label', n.payload->>'title',
    'subject', nullif(n.payload->>'body', ''), 'href', href, 'actionable', coalesce((n.payload->>'actionable')::boolean, false),
    'state', 'updated', 'read', n.read_at is not null, 'at', n.created_at);
end;
$$;

alter function app_private.notification_row(public.notifications) rename to notification_row_before_portal;
create function app_private.notification_row(n public.notifications) returns jsonb
language plpgsql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare r jsonb; w public.work_items; owner boolean; label text;
begin
  if n.target_kind = 'portal' then return app_private.portal_notification_row(n); end if;
  r := app_private.notification_row_before_portal(n);
  if r is null or n.target_kind <> 'request' then return r; end if;
  -- Request updates say what happened, from the recipient's side.
  select * into w from public.work_items where id = n.target_id;
  owner := exists(select 1 from public.term_memberships tm where tm.id = n.recipient_id and tm.member_id = w.owner_member_id);
  label := case when owner then case r->>'state'
      when 'needs_revision' then 'Changes asked on your request' when 'revision_draft' then 'Changes asked on your request'
      when 'approved' then 'Your request was approved' when 'completed' then 'Your request is complete'
      when 'rejected' then 'Your request was declined' when 'cancelled' then 'Request cancelled'
      when 'in_review' then 'Your request was sent' else 'Your request was updated' end
    else case when (r->>'actionable')::boolean then 'A request needs your review'
      when r->>'state' in ('approved', 'completed') then 'Request approved' when r->>'state' = 'rejected' then 'Request declined'
      when r->>'state' = 'cancelled' then 'Request cancelled' else 'Request update' end end;
  return r || jsonb_build_object('label', label, 'kind', 'request')
    || case when w.classification = 'ordinary' then jsonb_build_object('subject', left(w.title, 200)) else '{}'::jsonb end;
end;
$$;

-- ---------- device alerts ----------

alter function app_private.push_message(public.notifications, jsonb) rename to push_message_before_portal;
create function app_private.push_message(n public.notifications, p_row jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare href text := p_row->>'href';
begin
  if not app_private.notification_kind_enabled(n.recipient_id, app_private.notification_group_of(n)) then return null; end if;
  if n.target_kind in ('portal', 'request') then
    return jsonb_build_object('title', left(coalesce(nullif(p_row->>'label', ''), 'Workspace update'), 120),
      'body', left(coalesce(nullif(p_row->>'subject', ''), 'Open the workspace to see it.'), 300),
      'url', href, 'tag', href, 'urgency', 'normal');
  end if;
  return app_private.push_message_before_portal(n, p_row);
end;
$$;

-- ---------- Telegram ----------

alter function app_private.telegram_sources(app_private.telegram_links) rename to telegram_sources_before_portal;
create function app_private.telegram_sources(l app_private.telegram_links)
returns table(notification_id uuid, mode text, digest_day date, send_at timestamptz)
language sql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
  select * from app_private.telegram_sources_before_portal(l)
  union all
  select c.id, c.mode, case when c.mode = 'digest' then c.local_at::date end, app_private.telegram_not_before(c.mode, c.local_at)
  from (
    select n.id, case when pref.mode = 'mute' then 'mute' when pref.mode = 'digest' then 'digest' else 'immediate' end mode,
      n.created_at at time zone 'Asia/Manila' local_at
    from public.notifications n
    left join public.notification_preferences pref on pref.membership_id = n.recipient_id
    where n.recipient_id = l.membership_id and n.target_kind in ('portal', 'request') and n.read_at is null
      and n.created_at >= greatest(l.linked_at, pref.updated_at) and n.created_at > statement_timestamp() - interval '3 days'
      and app_private.notification_kind_enabled(n.recipient_id, app_private.notification_group_of(n))
  ) c
  where c.mode in ('immediate', 'digest')
$$;

-- Work items first (unchanged), then portal and request updates rendered as the member.
create or replace function public.telegram_job_items(p_id uuid, p_lease uuid) returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare job app_private.telegram_jobs; link app_private.telegram_links; w public.work_items; r record; items jsonb := '[]';
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date; n public.notifications; row_ jsonb; claims text;
begin
  select * into job from app_private.telegram_jobs where id = p_id and state = 'sending' and lease = p_lease
    and lease_until > statement_timestamp();
  if not found then return items; end if;
  select * into link from app_private.telegram_links where membership_id = job.membership_id and generation = job.generation
    and state = 'linked';
  if not found then return items; end if;
  for r in select distinct on (x.id) x.id, o.event_type from app_private.telegram_job_items i
      join public.notifications n on n.id = i.notification_id
      join public.work_items x on x.id = n.target_id and x.kind = n.target_kind
      left join public.outbox_jobs o on o.id = n.job_id
    where i.job_id = job.id and app_private.notification_pending(x) and app_private.notification_assignee(x) = job.membership_id
    order by x.id, n.created_at desc limit 3
  loop
    select * into w from public.work_items where id = r.id;
    items := items || jsonb_build_array(app_private.telegram_work_item(link, w, today)
      || jsonb_build_object('reason', app_private.telegram_reason(r.event_type)));
  end loop;
  if jsonb_array_length(items) < 3 and exists(select 1 from app_private.telegram_job_items i join public.notifications x on x.id = i.notification_id
      where i.job_id = job.id and x.target_kind in ('portal', 'request')) then
    claims := current_setting('request.jwt.claims', true);
    begin
      perform app_private.telegram_as_member(job.membership_id);
      for n in select x.* from app_private.telegram_job_items i join public.notifications x on x.id = i.notification_id
          where i.job_id = job.id and x.target_kind in ('portal', 'request') order by x.created_at desc, x.id loop
        exit when jsonb_array_length(items) >= 3;
        row_ := app_private.notification_row(n);
        if row_ is null or (row_->>'read')::boolean or row_->>'href' !~ '^/[a-z0-9][a-z0-9/_-]{0,180}([?]view=[a-z-]{1,30})?$' then continue; end if;
        items := items || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('kind', 'update',
          'headline', left(row_->>'label', 80), 'title', left(row_->>'subject', 120), 'path', substr(row_->>'href', 2))));
      end loop;
    exception when others then
      raise warning using message = 'telegram_update_items_failed', detail = sqlstate;
    end;
    perform set_config('request.jwt.claims', coalesce(claims, ''), true);
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', 'service_role', true);
  end if;
  return items;
end;
$$;

-- ---------- email ----------

-- One portal_update email per unread portal or request notification of the last 24 hours, for people with
-- email reminders on and alert timing "Right away"; at most one per target, kind and Manila day.
create function app_private.email_enqueue_portal(p_term_id uuid, p_now timestamptz, p_limit integer) returns integer
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare a app_private.email_sender_approvals; day date; local_time time; candidate record; added integer; n integer := 0; key text;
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
    select pr.membership_id, pr.generation, pr.email_hash, nt.id notification_id,
      'note:' || nt.target_id || ':' || coalesce(nt.kind, nt.target_kind) || ':' || day reminder_key
    from app_private.email_digest_preferences pr
      join public.term_memberships tm on tm.id = pr.membership_id and tm.term_id = p_term_id
      join public.notifications nt on nt.recipient_id = pr.membership_id and nt.read_at is null
        and nt.created_at > p_now - interval '24 hours' and nt.created_at >= pr.opted_at and nt.target_kind in ('portal', 'request')
    where pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
      and pr.email_hash = encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id), 'UTF8')), 'hex')
      and not exists(select 1 from public.notification_preferences np where np.membership_id = pr.membership_id and np.mode <> 'immediate')
      and coalesce(nt.kind, '') <> 'developer.error'
      and app_private.notification_kind_enabled(pr.membership_id, app_private.notification_group_of(nt))
    order by nt.created_at, nt.id
  loop
    exit when n >= p_limit;
    key := candidate.reminder_key;
    if exists(select 1 from app_private.email_digest_jobs x where x.membership_id = candidate.membership_id and x.reminder_key = key) then
      continue; end if;
    if app_private.email_reminder_content_v2('portal_update', jsonb_build_object('notificationId', candidate.notification_id),
      candidate.membership_id, p_term_id, day, p_now) is null then continue; end if;
    insert into app_private.email_digest_jobs(term_id, membership_id, generation, email_hash, digest_day, next_at, kind, reminder_key, payload)
      values (p_term_id, candidate.membership_id, candidate.generation, candidate.email_hash, day, p_now, 'portal_update', key,
        jsonb_build_object('notificationId', candidate.notification_id))
      on conflict (membership_id, reminder_key) do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end;
$$;

alter function app_private.email_reminder_content_v2(text, jsonb, uuid, uuid, date, timestamptz) rename to email_reminder_content_v2_before_portal;
create function app_private.email_reminder_content_v2(p_kind text, p_payload jsonb, p_membership uuid, p_term uuid, p_day date, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare n public.notifications; row_ jsonb; claims text;
begin
  if p_kind is distinct from 'portal_update' then
    return app_private.email_reminder_content_v2_before_portal(p_kind, p_payload, p_membership, p_term, p_day, p_now);
  end if;
  if p_payload is null or p_membership is null or p_term is null or p_now is null
    or coalesce(p_payload->>'notificationId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or exists(select 1 from public.notification_preferences np where np.membership_id = p_membership and np.mode <> 'immediate') then
    return null;
  end if;
  select * into n from public.notifications where id = (p_payload->>'notificationId')::uuid and recipient_id = p_membership;
  if n.id is null or n.read_at is not null or n.created_at <= p_now - interval '24 hours' or n.target_kind not in ('portal', 'request')
    or not app_private.notification_kind_enabled(p_membership, app_private.notification_group_of(n)) then
    return null;
  end if;
  -- Rendered as the member, so the same live access checks as the bell apply; the caller's claims come back after.
  claims := current_setting('request.jwt.claims', true);
  begin
    perform app_private.telegram_as_member(p_membership);
    row_ := app_private.notification_row(n);
  exception when others then row_ := null;
  end;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(nullif(claims, '')::jsonb->>'sub', ''), true);
  perform set_config('request.jwt.claim.role', coalesce(nullif(claims, '')::jsonb->>'role', 'service_role'), true);
  if row_ is null or (row_->>'read')::boolean or row_->>'href' !~ '^/[a-z0-9][a-z0-9/_-]{0,180}([?]view=[a-z-]{1,30})?$' then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object('type', 'portal_update', 'path', substr(row_->>'href', 2),
    'headline', left(row_->>'label', 120), 'title', left(row_->>'subject', 160)));
end;
$$;

alter function public.enqueue_notification_reminders(integer) rename to enqueue_notification_reminders_before_portal;
alter function public.enqueue_notification_reminders_before_portal(integer) set schema app_private;
create function public.enqueue_notification_reminders(p_limit integer default 100) returns integer
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare n integer; term uuid;
begin
  n := app_private.enqueue_notification_reminders_before_portal(p_limit);
  for term in select s.term_id from app_private.email_sender_approvals s where s.revoked_at is null order by s.term_id loop
    begin
      n := n + app_private.email_enqueue_portal(term, statement_timestamp(), p_limit);
    exception when others then
      raise warning using message = 'email_portal_enqueue_failed', detail = sqlstate;
    end;
  end loop;
  return n;
end;
$$;

-- ---------- switches ----------

-- {groups:[{group, enabled}]} for the caller. 'developer' is listed only for developers.
create function public.read_notification_kinds(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m uuid; dev boolean;
begin
  m := public.current_term_membership(p_term_id);
  if m is null or not public.has_capability(p_term_id, 'workspace.read') then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  dev := app_private.feature_request_is_developer(m);
  return jsonb_build_object('groups', (select jsonb_agg(jsonb_build_object('group', g, 'enabled', app_private.notification_kind_enabled(m, g)) order by o)
    from unnest(array['requests', 'reviews', 'handoffs', 'announcements', 'feature_requests', 'developer']) with ordinality x(g, o)
    where g <> 'developer' or dev));
end;
$$;

create function public.set_notification_kind(p_term_id uuid, p_group text, p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  m := public.current_term_membership(p_term_id);
  if m is null or not public.has_capability(p_term_id, 'workspace.read') then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_enabled is null or p_group is null or p_group not in ('requests', 'reviews', 'handoffs', 'announcements', 'feature_requests', 'developer')
    or (p_group = 'developer' and not app_private.feature_request_is_developer(m)) then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  insert into app_private.notification_kind_preferences(membership_id, kind_group, enabled) values (m, p_group, p_enabled)
  on conflict (membership_id, kind_group) do update set enabled = excluded.enabled, updated_at = statement_timestamp();
  return jsonb_build_object('group', p_group, 'enabled', p_enabled);
end;
$$;

revoke all on function app_private.notification_kind_group(text), app_private.notification_group_of(public.notifications),
  app_private.notification_kind_enabled(uuid, text), app_private.notify(uuid, text, uuid, text, text, text, text, boolean),
  app_private.notify_member(uuid, uuid, text, uuid, text, text, text, text, boolean),
  app_private.portal_notification_row(public.notifications), app_private.notification_row(public.notifications),
  app_private.push_message(public.notifications, jsonb), app_private.telegram_sources(app_private.telegram_links),
  app_private.email_enqueue_portal(uuid, timestamptz, integer),
  app_private.email_reminder_content_v2(text, jsonb, uuid, uuid, date, timestamptz),
  app_private.enqueue_notification_reminders_before_portal(integer),
  public.enqueue_notification_reminders(integer), public.read_notification_kinds(uuid), public.set_notification_kind(uuid, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.read_notification_kinds(uuid), public.set_notification_kind(uuid, text, boolean) to authenticated;
-- dispatch-notifications calls this with the service key, as before.
grant execute on function public.enqueue_notification_reminders(integer) to service_role;

do $$
begin
  if exists(select 1 from app_private.disposition_sources s where s.source_key in ('public.notifications', 'app_private.email_digest_jobs',
      'app_private.notification_kind_preferences') and s.structure_hash is distinct from app_private.disposition_structure(s.source_key))
    or (select count(*) from app_private.disposition_sources s where s.source_key = 'app_private.notification_kind_preferences') <> 1 then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed';
  end if;
end $$;

commit;

-- Every alert says what happened (owner, 2026-12-08, on the live Telegram bot): "can't you give the details
-- there already rather than making them open the app?"
--
-- Cause. public.telegram_job_items only rendered (a) pending tasks and deliverables assigned to the member and
-- (b) portal and request notifications. Everything else in a job produced no item, so the sender fell back to
-- "You have a new update. It is waiting in your notifications": mentions and comments, tasks that were already
-- done or cancelled by the time the alert went out (status changes such as "marked done"), handovers and
-- agreements from the outbox. Portal items also carried only a headline and a title: no who, no committee, no
-- excerpt of the reply or announcement.
--
-- Fix. One detail builder, app_private.notification_detail(notification, row), used by Telegram, email and
-- device alerts. It runs only on a row that app_private.notification_row already returned for the member (so
-- the live access checks of the bell still decide what may be shown) and adds, per kind:
--   event      a stable key the senders use for the symbol and the button ('developer.reply', 'mention',
--              'task.done', 'request', 'announcement', 'handoff.proposed', ...)
--   headline   what happened, specific to the kind ("New comment on your task", "Task marked done", ...)
--   title      the item's name; restricted (non-ordinary) work never shows a title, excerpt, committee or code
--   excerpt    a short excerpt (max 200) of a reply, comment, mention, report or announcement
--   who, committee, due (Manila date), code (request tracking id), status
--   path       the exact item (task, deliverable, request, review, ticket, announcement, handover)
-- telegram_job_items now returns up to five items: pending assigned work first (with Done / Snooze buttons,
-- plus the comment or mention excerpt when that is what happened), then every other notification in the job
-- as a detailed 'update' item. Read notifications are still described (the alert was already queued; content
-- beats an empty "open the app"). The generic text remains only when nothing is visible to the member anymore.
--
-- Deploy order: the edge functions first (the new sender accepts up to five items and the new fields), then
-- this migration. Older senders reject more than three items and fall back to the generic text.
begin;

-- ---------- small helpers ----------

create function app_private.notification_text(p_value text, p_limit integer) returns text
language sql immutable set search_path = '' as $$
  select case when t = '' then null when length(t) > p_limit then rtrim(left(t, p_limit - 1)) || chr(8230) else t end
  from (select btrim(regexp_replace(regexp_replace(coalesce(p_value, ''), '[[:cntrl:]]+', ' ', 'g'), '[[:space:]]+', ' ', 'g')) t) x
$$;

create function app_private.notification_state_label(p_state text) returns text
language sql immutable set search_path = '' as $$
  select case p_state
    when 'todo' then 'To do' when 'in_progress' then 'In progress' when 'ready_for_review' then 'Ready for review'
    when 'in_review' then 'In review' when 'needs_revision' then 'Changes asked' when 'revision_draft' then 'Changes asked'
    when 'changes_requested' then 'Changes asked' when 'needs_info' then 'Needs more info' when 'updated' then null
    else case when coalesce(p_state, '') ~ '^[a-z_]{2,30}$' then upper(left(replace(p_state, '_', ' '), 1)) || substr(replace(p_state, '_', ' '), 2) end
  end
$$;

create function app_private.notification_member_name(p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(m.display_name, 60) from public.members m where m.id = p_member
$$;

create function app_private.notification_unit_name(p_unit uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(u.name, 60) from public.org_units u where u.id = p_unit and u.archived_at is null
$$;

-- Author and body of the current published revision of a work comment.
create function app_private.notification_comment(p_comment uuid, p_work uuid) returns table(author text, body text)
language sql stable security definer set search_path = '' as $$
  select c.author_name, cr.body from public.comments c
    join public.comment_revisions cr on cr.comment_id = c.id and cr.revision = c.version
  where c.id = p_comment and c.work_item_id = p_work and c.state = 'published'
$$;

-- ---------- the detail builder ----------

-- p_row must be app_private.notification_row(n) for the recipient (non-null means the member may see it).
create function app_private.notification_detail(n public.notifications, p_row jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare
  j public.outbox_jobs; w public.work_items; fr app_private.feature_requests; h public.handoffs; a public.synergy_agreements;
  req public.requests; me uuid; href text := p_row->>'href'; state text := p_row->>'state'; noun text;
  event text; headline text := p_row->>'label'; title text; excerpt text; who text; committee text; due date; code text;
  status text; comment_id uuid;
begin
  if n.id is null or p_row is null or href is null or href !~ '^/[a-z0-9][a-z0-9/_-]{0,180}([?]view=[a-z-]{1,30})?$' then return null; end if;
  select tm.member_id into me from public.term_memberships tm where tm.id = n.recipient_id;
  if n.job_id is not null then select * into j from public.outbox_jobs where id = n.job_id; end if;

  if n.target_kind = 'portal' then
    event := n.kind;
    title := n.payload->>'body';
    if n.kind like 'feature.%' or (n.kind like 'developer.%' and n.kind <> 'developer.error') then
      select * into fr from app_private.feature_requests where id = n.target_id;
      if fr.id is not null then
        title := fr.title;
        if n.kind in ('developer.report', 'developer.message') then
          who := app_private.member_name(fr.requester_id);
          excerpt := fr.details;
        elsif n.dedupe_key ~ '^frc:[0-9a-f-]{36}$' then
          select c.body into excerpt from app_private.feature_request_comments c
            where c.id = substr(n.dedupe_key, 5)::uuid and c.request_id = fr.id and not c.internal;
        end if;
        if n.kind = 'feature.reply' then who := 'Developer'; end if;
        status := app_private.notification_state_label(fr.status);
      end if;
    elsif n.kind = 'announcement' then
      select left(coalesce(nullif(btrim(v.definition->>'title'), ''), title), 120), v.definition->>'body' into title, excerpt
        from public.presentation_versions v where v.control_id = n.target_id order by v.version desc limit 1;
    elsif n.kind in ('review.waiting', 'task.shared') then
      select * into w from public.work_items where id = n.target_id;
      if n.kind = 'review.waiting' then
        select left(t.assignee_name, 60) into who from public.tasks t where t.work_item_id = w.id;
      end if;
    elsif n.kind like 'handoff.%' then
      select * into h from public.handoffs where id = n.target_id;
      select * into w from public.work_items where id = h.source_task_id;
      who := app_private.notification_member_name(case when me = h.receiver_member_id then h.sender_member_id else h.receiver_member_id end);
      status := app_private.notification_state_label(h.state);
    end if;

  elsif n.target_kind = 'request' then
    event := 'request';
    select * into w from public.work_items where id = j.work_item_id;
    select * into req from public.requests where work_item_id = w.id;
    code := req.tracking_id;
    committee := app_private.notification_unit_name(req.receiving_unit_id);
    if w.owner_member_id is distinct from me then who := app_private.notification_member_name(w.owner_member_id); end if;
    status := app_private.notification_state_label(state);

  elsif n.target_kind = 'agreement' then
    event := 'agreement';
    select * into a from public.synergy_agreements where id = n.target_id;
    select * into w from public.work_items where id = a.parent_work_item_id;
    headline := 'Committee agreement update';
    status := app_private.notification_state_label(a.state);
    committee := app_private.notification_unit_name(a.requester_unit_id);

  elsif n.target_kind = 'handoff' then
    select * into h from public.handoffs where id = n.target_id;
    select * into w from public.work_items where id = h.source_task_id;
    event := 'handoff.' || coalesce(h.state, 'updated');
    headline := case h.state when 'proposed' then case when me = h.receiver_member_id then 'Handover for you' else 'Handover sent' end
      when 'changes_requested' then 'Changes asked on a handover' when 'accepted' then 'Handover accepted'
      when 'declined' then 'Handover declined' else 'Handover update' end;
    who := app_private.notification_member_name(case when me = h.receiver_member_id then h.sender_member_id else h.receiver_member_id end);

  else
    -- Tasks, deliverables and mentions (outbox notifications).
    select * into w from public.work_items where id = case when n.target_kind in ('task', 'deliverable') then n.target_id else j.work_item_id end;
    noun := case w.kind when 'deliverable' then 'deliverable' else 'task' end;
    status := app_private.notification_state_label(state);
    if n.target_kind = 'mention' or j.event_type = 'comment_mentions' then
      event := 'mention'; headline := 'You were mentioned';
      comment_id := case when n.target_kind = 'mention' then n.target_id
        when coalesce(j.payload->>'commentId', '') ~ '^[0-9a-f-]{36}$' then (j.payload->>'commentId')::uuid end;
    elsif j.event_type = 'add_comment' then
      event := 'comment'; headline := 'New comment on your ' || noun;
      if coalesce(j.payload->>'commentId', '') ~ '^[0-9a-f-]{36}$' then comment_id := (j.payload->>'commentId')::uuid; end if;
    elsif state = 'done' then event := noun || '.done'; headline := initcap(noun) || ' marked done';
    elsif state = 'cancelled' then event := noun || '.cancelled'; headline := initcap(noun) || ' cancelled';
    elsif j.event_type = 'work_overdue' then event := noun || '.overdue'; headline := initcap(noun) || ' overdue';
    elsif j.event_type = 'work_due' then event := noun || '.due'; headline := initcap(noun) || ' due soon';
    elsif j.event_type in ('create_task', 'assign_task', 'create_deliverable') then event := noun || '.assigned'; headline := 'New ' || noun || ' for you';
    elsif j.event_type = 'transition_task' and status is not null then event := noun || '.moved'; headline := 'Task moved to ' || lower(status);
    elsif j.event_type = 'submit_deliverable' then event := noun || '.review'; headline := 'Ready for your review';
    elsif j.event_type = 'reopen_deliverable' then event := noun || '.sent_back'; headline := 'Sent back to you';
    elsif j.event_type = 'accept_deliverable' then event := noun || '.accepted'; headline := 'Your deliverable was accepted';
    else event := noun || '.updated'; headline := initcap(noun) || ' updated';
    end if;
    if comment_id is not null then select c.author, c.body into who, excerpt from app_private.notification_comment(comment_id, w.id) c; end if;
  end if;

  if w.id is not null then
    -- Restricted work: no title, excerpt, committee or code ever leaves the app through an alert.
    if w.classification::text is distinct from 'ordinary' then
      title := case when n.target_kind = 'portal' and n.kind like 'developer.%' then title end; excerpt := null; code := null; committee := null;
    else
      title := coalesce(w.title, title);
      committee := coalesce(committee, app_private.notification_unit_name(w.lead_unit_id));
    end if;
    if w.kind in ('task', 'deliverable') and coalesce(state, '') not in ('done', 'cancelled', 'accepted') then
      due := coalesce(w.due_on, (w.due_at at time zone 'Asia/Manila')::date);
    end if;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'event', case when event ~ '^[a-z_]{2,20}([.][a-z_]{2,30})?$' then event end,
    'headline', app_private.notification_text(coalesce(headline, 'Workspace update'), 80),
    'title', app_private.notification_text(title, 120),
    'excerpt', app_private.notification_text(excerpt, 200),
    'who', app_private.notification_text(who, 60),
    'committee', app_private.notification_text(committee, 60),
    'due', to_char(due, 'YYYY-MM-DD'),
    'code', app_private.notification_text(code, 40),
    'status', app_private.notification_text(status, 40),
    'path', substr(href, 2)));
end;
$$;

-- ---------- Telegram ----------

-- Up to five items: pending assigned work first (with its action buttons), then every other notification of
-- the job as a detailed 'update' item. Notification rows are rendered as the member.
create or replace function public.telegram_job_items(p_id uuid, p_lease uuid) returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare job app_private.telegram_jobs; link app_private.telegram_links; w public.work_items; r record; items jsonb := '[]';
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date; n public.notifications; detail jsonb;
  claims text; seen text[] := '{}'; item jsonb; as_member boolean := false;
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
        if detail is null or detail->>'path' = any(seen) then continue; end if;
        seen := seen || (detail->>'path');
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

-- ---------- email (portal_update) ----------

create or replace function app_private.email_reminder_content_v2(p_kind text, p_payload jsonb, p_membership uuid, p_term uuid, p_day date, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare n public.notifications; row_ jsonb; detail jsonb; claims text;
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

-- ---------- device alerts ----------

-- Portal, request, mention, handover and agreement alerts: the headline as the title, then the item, who,
-- committee, code and due date, then the excerpt. Work reminders keep their existing copy.
create or replace function app_private.push_message(n public.notifications, p_row jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' set "TimeZone" to 'UTC' as $$
declare href text := p_row->>'href'; d jsonb; facts text; due text;
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  if not app_private.notification_kind_enabled(n.recipient_id, app_private.notification_group_of(n)) then return null; end if;
  if n.target_kind in ('portal', 'request', 'mention', 'handoff', 'agreement') then
    d := app_private.notification_detail(n, p_row);
    if d->>'due' is not null then
      due := app_private.telegram_due_label((d->>'due')::date, today);
      due := upper(left(due, 1)) || substr(due, 2);
    end if;
    facts := concat_ws(' · ', d->>'title', d->>'who', d->>'committee', d->>'code', due);
    return jsonb_build_object('title', left(coalesce(d->>'headline', nullif(p_row->>'label', ''), 'Workspace update'), 120),
      'body', left(coalesce(nullif(concat_ws(E'\n', nullif(facts, ''), '"' || (d->>'excerpt') || '"'), ''),
        nullif(p_row->>'subject', ''), 'Open the workspace to see it.'), 300),
      'url', href, 'tag', href, 'urgency', 'normal');
  end if;
  return app_private.push_message_before_portal(n, p_row);
end;
$$;

revoke all on function app_private.notification_text(text, integer), app_private.notification_state_label(text),
  app_private.notification_member_name(uuid), app_private.notification_unit_name(uuid), app_private.notification_comment(uuid, uuid),
  app_private.notification_detail(public.notifications, jsonb), app_private.email_reminder_content_v2(text, jsonb, uuid, uuid, date, timestamptz),
  app_private.push_message(public.notifications, jsonb)
  from public, anon, authenticated, service_role;

commit;

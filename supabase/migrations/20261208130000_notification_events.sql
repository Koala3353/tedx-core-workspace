-- Events that now notify (owner request, 2026-12-08), on top of 20261208120000_portal_notifications.sql.
-- Every hook below is an AFTER trigger that calls app_private.notify and swallows its own errors, so a
-- notification can never undo or block the change that caused it. Nobody is notified about their own action.
--
--   Developer portal
--     feature_requests insert          developers (not the sender): new bug report / feature request /
--                                      improvement / message, or a bug ticket made from an error
--     feature_request_comments insert  public reply by a developer -> the requester ("The developer replied");
--                                      reply by anyone else -> developers ("<name> replied")
--     feature_request_events insert    status change by someone else -> the requester ("Your request is planned",
--                                      "The developer needs more from you", ...)
--     client_errors insert             a new error group -> developers (at most 10 an hour each)
--   Announcements
--     presentation_versions insert     first publication of an announcement -> its audience (core team or the
--                                      committee), not the publisher; "to confirm" when it asks for a read receipt
--   Reviews
--     tasks workflow_state -> ready_for_review
--                                      the people who check it ("Waiting for your OK"): the task committee's other
--                                      heads, or the project managers when there is no other head
--   Handovers
--     handoffs insert / state change   proposed -> receiver; changes asked, accepted, declined -> sender
--   Shared tasks (committee setup tasks shared between co-heads, and any other shared task)
--     task_collaborators insert        the added collaborator ("Added to a task")
--
-- Request workflow events (submitted to your committee, approved, changes asked, declined, assigned to a
-- reviewer, borrow requests to Logistics) already reach the requester, the current reviewers and the
-- receiving committee's heads through the outbox ('request' notifications); 20261208120000 gives them clear
-- labels and carries them to Telegram, email and devices.
begin;

-- Developers' current memberships in a term (or every active term when p_term is null).
create function app_private.developer_recipients(p_organization uuid, p_term uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select tm.id from app_private.developer_members d
    join public.term_memberships tm on tm.member_id = d.member_id and tm.organization_id = d.organization_id
    join public.terms t on t.id = tm.term_id and t.state = 'active'
  where (p_organization is null or d.organization_id = p_organization) and (p_term is null or tm.term_id = p_term)
    and tm.membership_kind = 'core' and tm.status = 'active' and tm.ends_at > statement_timestamp()
$$;

create function app_private.member_name(p_membership uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.display_name from public.term_memberships tm join public.members m on m.id = tm.member_id where tm.id = p_membership), 'Someone')
$$;

-- ---------- developer portal ----------

create function app_private.notify_feature_request_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text := app_private.member_name(new.requester_id); title text; recipient uuid;
begin
  title := case new.kind when 'bug' then case when new.source = 'error' then 'Bug ticket made from an error' else 'New bug report' end
    when 'feature' then 'New feature request' when 'improvement' then 'New improvement idea' else 'New message for you' end;
  for recipient in select x from app_private.developer_recipients(new.organization_id, new.term_id) x where x <> new.requester_id loop
    perform app_private.notify(recipient, case when new.kind = 'message' then 'developer.message' else 'developer.report' end, new.id,
      title, left(new.title, 140) || ' · from ' || who, '/developer/requests/' || new.id, 'fr:' || new.id || ':new', true);
  end loop;
  return null;
exception when others then
  raise warning using message = 'feature_request_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_created after insert on app_private.feature_requests
  for each row execute function app_private.notify_feature_request_created();

create function app_private.notify_feature_request_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r app_private.feature_requests; recipient uuid;
begin
  if new.internal then return null; end if;
  select * into r from app_private.feature_requests where id = new.request_id;
  if app_private.feature_request_is_developer(new.author_id) then
    if new.author_id <> r.requester_id then
      perform app_private.notify(r.requester_id, 'feature.reply', r.id, 'The developer replied', left(r.title, 140),
        '/feature-requests/' || r.id, 'frc:' || new.id, true);
    end if;
  else
    for recipient in select x from app_private.developer_recipients(r.organization_id, r.term_id) x where x <> new.author_id loop
      perform app_private.notify(recipient, 'developer.reply', r.id, app_private.member_name(new.author_id) || ' replied',
        left(r.title, 140), '/developer/requests/' || r.id, 'frc:' || new.id, true);
    end loop;
  end if;
  return null;
exception when others then
  raise warning using message = 'feature_request_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_comment after insert on app_private.feature_request_comments
  for each row execute function app_private.notify_feature_request_comment();

create function app_private.notify_feature_request_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r app_private.feature_requests;
begin
  if new.from_status is null or new.from_status = new.to_status then return null; end if;
  select * into r from app_private.feature_requests where id = new.request_id;
  if r.requester_id = new.changed_by then return null; end if;
  perform app_private.notify(r.requester_id, 'feature.status', r.id,
    case new.to_status when 'planned' then 'Your request is planned' when 'in_progress' then 'The developer is working on your request'
      when 'done' then 'Your request is done' when 'declined' then 'Your request was declined'
      when 'needs_info' then 'The developer needs more from you' else 'Your request is open again' end,
    left(r.title, 140), '/feature-requests/' || r.id, 'fre:' || new.id, new.to_status = 'needs_info');
  return null;
exception when others then
  raise warning using message = 'feature_request_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_status after insert on app_private.feature_request_events
  for each row execute function app_private.notify_feature_request_status();

create function app_private.notify_client_error() returns trigger
language plpgsql security definer set search_path = '' as $$
declare recipient uuid;
begin
  for recipient in select x from app_private.developer_recipients(null, null) x loop
    if (select count(*) from public.notifications n where n.recipient_id = recipient and n.kind = 'developer.error'
        and n.created_at > statement_timestamp() - interval '1 hour') >= 10 then continue; end if;
    perform app_private.notify(recipient, 'developer.error', md5(new.fingerprint)::uuid, 'New error in the app',
      left(new.message, 160) || ' · ' || new.route, '/developer?view=errors', 'err:' || new.fingerprint, false);
  end loop;
  return null;
exception when others then
  raise warning using message = 'client_error_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_new_group after insert on app_private.client_errors
  for each row execute function app_private.notify_client_error();

-- ---------- announcements ----------

create function app_private.notify_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.presentation_controls; ack boolean; recipient uuid; title text;
begin
  if new.version <> 1 then return null; end if;
  select * into c from public.presentation_controls where work_item_id = new.control_id and kind = 'bulletin';
  if c.work_item_id is null then return null; end if;
  ack := coalesce((new.definition->>'requiredAck')::boolean, false);
  title := left(coalesce(nullif(btrim(new.definition->>'title'), ''), 'Announcement'), 140);
  for recipient in
    select tm.id from public.term_memberships tm join public.members m on m.id = tm.member_id
    where tm.term_id = c.term_id and tm.membership_kind = 'core' and tm.status = 'active' and tm.ends_at > statement_timestamp()
      and m.auth_user_id is distinct from new.actor_id
      and (c.target_kind = 'term' or (c.target_kind = 'unit' and exists(select 1 from public.unit_memberships um
        where um.term_membership_id = tm.id and um.unit_id = c.target_id and um.status = 'active'
          and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp())))
  loop
    perform app_private.notify(recipient, 'announcement', c.work_item_id,
      case when ack then 'New announcement to confirm' else 'New announcement' end, title,
      '/announcements/' || c.work_item_id, 'ann:' || c.work_item_id, ack);
  end loop;
  return null;
exception when others then
  raise warning using message = 'announcement_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_published after insert on public.presentation_versions
  for each row execute function app_private.notify_announcement();

-- ---------- reviews: "Waiting for your OK" ----------

create function app_private.notify_task_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w public.work_items; who text; body text; reviewer uuid; any_head boolean := false;
begin
  if new.workflow_state <> 'ready_for_review' or old.workflow_state is not distinct from new.workflow_state then return null; end if;
  select * into w from public.work_items where id = new.work_item_id;
  select m.display_name into who from public.members m where m.id = new.assignee_id;
  body := case when w.classification = 'ordinary' then left(w.title, 140) else 'A task' end || coalesce(' · from ' || who, '');
  for reviewer in select h.member_id from app_private.task_review_heads(w.id) h loop
    any_head := true;
    perform app_private.notify_member(w.term_id, reviewer, 'review.waiting', w.id, 'Waiting for your OK', body,
      '/tasks/' || w.id, 'rev:' || w.id || ':' || w.version, true);
  end loop;
  if not any_head then
    for reviewer in select p.member_id from app_private.task_review_pms(w.id) p loop
      perform app_private.notify_member(w.term_id, reviewer, 'review.waiting', w.id, 'Waiting for your OK', body,
        '/tasks/' || w.id, 'rev:' || w.id || ':' || w.version, true);
    end loop;
  end if;
  return null;
exception when others then
  raise warning using message = 'task_review_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_review after update of workflow_state on public.tasks
  for each row execute function app_private.notify_task_review();

-- ---------- handovers ----------

create function app_private.notify_handoff() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w public.work_items; body text; to_member uuid; title text; actor uuid;
begin
  if tg_op = 'UPDATE' and old.state is not distinct from new.state then return null; end if;
  select * into w from public.work_items where id = new.source_task_id;
  body := case when w.classification = 'ordinary' then left(w.title, 140) else 'A task' end;
  select m.id into actor from public.members m where m.auth_user_id = auth.uid() and m.organization_id = new.organization_id;
  case new.state
    when 'proposed' then to_member := new.receiver_member_id; title := 'Handover for you';
    when 'changes_requested' then to_member := new.sender_member_id; title := 'Changes asked on your handover';
    when 'accepted' then to_member := new.sender_member_id; title := 'Your handover was accepted';
    when 'declined' then to_member := new.sender_member_id; title := 'Your handover was declined';
    else return null;
  end case;
  if to_member is not distinct from actor then return null; end if;
  perform app_private.notify_member(new.term_id, to_member, 'handoff.' || new.state, new.id, title, body,
    '/working-together/handoffs/' || new.id, 'ho:' || new.id || ':' || new.state || ':' || new.version,
    new.state in ('proposed', 'changes_requested'));
  return null;
exception when others then
  raise warning using message = 'handoff_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_state after insert or update of state on public.handoffs
  for each row execute function app_private.notify_handoff();

-- ---------- shared tasks ----------

create function app_private.notify_task_collaborator() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w public.work_items;
begin
  select * into w from public.work_items where id = new.work_item_id;
  if w.owner_member_id = new.member_id
    or exists(select 1 from public.members m where m.id = new.member_id and m.auth_user_id = auth.uid()) then return null; end if;
  perform app_private.notify_member(new.term_id, new.member_id, 'task.shared', w.id, 'Added to a task',
    case when w.classification = 'ordinary' then left(w.title, 140) else 'A task' end,
    '/tasks/' || w.id, 'collab:' || w.id || ':' || new.member_id, true);
  return null;
exception when others then
  raise warning using message = 'task_collaborator_notify_failed', detail = sqlstate; return null;
end;
$$;
create trigger notify_added after insert on public.task_collaborators
  for each row execute function app_private.notify_task_collaborator();

revoke all on function app_private.developer_recipients(uuid, uuid), app_private.member_name(uuid),
  app_private.notify_feature_request_created(), app_private.notify_feature_request_comment(), app_private.notify_feature_request_status(),
  app_private.notify_client_error(), app_private.notify_announcement(), app_private.notify_task_review(), app_private.notify_handoff(),
  app_private.notify_task_collaborator()
  from public, anon, authenticated, service_role;

commit;

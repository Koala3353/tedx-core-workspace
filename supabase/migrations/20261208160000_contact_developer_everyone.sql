-- One way to contact the developer (owner request, 2026-12-08): "isn't 'Request a feature or report a bug'
-- similar to 'Message the developer'? Combine it under Request a feature."
--
-- The in-app "Message the developer" sheet is retired. Every "Message the developer" button now opens the
-- Request a feature page, which gains a fourth kind, "A question or message" (kind 'message', the same kind
-- the developer-message edge function already stores). So:
--
--   Who can send: every core member of the term (was heads, PMs and admins only). Guests still cannot: they
--                 have no core membership, so app_private.request_actor refuses them before this check, and
--                 the image upload check already requires a core membership. Developers can always send.
--   Kinds:        create_feature_request accepts 'message' too; it is stored with source 'message' (the
--                 feature_requests_source_shape constraint ties the two together).
--   Page/device:  messages may carry the page address and device like bugs do, and the detail returns them
--                 for messages as well as bugs (messages stored by the edge function already had them).
--
-- Unchanged: requesters see only their own requests; developers (app_private.developer_members) see every
-- request in the inbox; only developers change status or write internal notes. The insert trigger from
-- 20261208130000_notification_events.sql notifies the developer for every kind, messages included.
-- Grants are kept: create or replace keeps each function's owner and privileges.
begin;

-- Every core member of the term, and developers.
create or replace function app_private.feature_request_can_submit(p_term uuid, p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.feature_request_is_developer(p_membership)
    or exists(select 1 from public.term_memberships tm
      where tm.id = p_membership and tm.term_id = p_term and tm.membership_kind = 'core' and tm.status = 'active'
        and tm.joined_at <= statement_timestamp() and tm.ends_at > statement_timestamp())
$$;

create or replace function app_private.feature_request_detail(r app_private.feature_requests, p_developer boolean, p_actor uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.feature_request_summary(r, p_developer) || jsonb_build_object(
    'details', r.details, 'linkUrl', r.link_url,
    'bug', case when r.kind = 'bug' then jsonb_build_object('expected', r.bug_expected, 'steps', r.bug_steps,
        'device', r.device_info, 'pageUrl', r.page_url)
      when r.kind = 'message' and (r.device_info is not null or r.page_url is not null) then jsonb_build_object('expected', null, 'steps', null,
        'device', r.device_info, 'pageUrl', r.page_url) end,
    'images', coalesce((select jsonb_agg(app_private.feature_request_image_json(i) order by i.created_at, i.id)
      from app_private.feature_request_images i where i.request_id = r.id and i.comment_id is null), '[]'::jsonb),
    'viewer', jsonb_build_object('developer', p_developer, 'requester', r.requester_id = p_actor,
      'memberId', (select tm.member_id from public.term_memberships tm where tm.id = p_actor)),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'internal', c.internal,
        'createdAt', c.created_at, 'author', app_private.feature_request_person(c.author_id),
        'images', coalesce((select jsonb_agg(app_private.feature_request_image_json(i) order by i.created_at, i.id)
          from app_private.feature_request_images i where i.comment_id = c.id), '[]'::jsonb)) order by c.created_at, c.id)
      from app_private.feature_request_comments c where c.request_id = r.id and (p_developer or not c.internal)), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'from', e.from_status, 'to', e.to_status, 'note', e.note,
        'createdAt', e.created_at, 'by', app_private.feature_request_person(e.changed_by)) order by e.created_at, e.id)
      from app_private.feature_request_events e where e.request_id = r.id), '[]'::jsonb))
$$;

-- p_bug: bug {expected, steps, device, pageUrl}; message {device, pageUrl}. Otherwise as before.
create or replace function public.create_feature_request(p_term_id uuid, p_kind text, p_title text, p_details text,
  p_area text default null, p_urgency text default 'normal', p_link_url text default null, p_key uuid default null,
  p_bug jsonb default null, p_images jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; r app_private.feature_requests; dev boolean;
  v_title text; v_details text; v_area text; v_link text; v_expected text; v_steps text; v_device text; v_page text;
begin
  actor := app_private.request_actor(p_term_id, true);
  if not app_private.feature_request_can_submit(p_term_id, actor.id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  dev := app_private.feature_request_is_developer(actor.id);
  if p_key is null then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  select * into r from app_private.feature_requests where id = p_key;
  if r.id is not null then
    if r.requester_id <> actor.id then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
    return app_private.feature_request_detail(r, dev, actor.id);
  end if;
  v_title := app_private.feature_request_text(p_title, 140);
  v_details := app_private.feature_request_text(p_details, 4000);
  v_area := app_private.feature_request_text(p_area, 120);
  v_link := app_private.feature_request_text(p_link_url, 500);
  if p_kind in ('bug', 'message') and p_bug is not null and jsonb_typeof(p_bug) = 'object' then
    if p_kind = 'bug' then
      v_expected := app_private.feature_request_text(p_bug->>'expected', 2000);
      v_steps := app_private.feature_request_text(p_bug->>'steps', 4000);
    end if;
    v_device := left(app_private.feature_request_text(p_bug->>'device', 500), 500);
    v_page := left(app_private.feature_request_text(p_bug->>'pageUrl', 500), 500);
  end if;
  if p_kind is null or p_kind not in ('feature', 'bug', 'improvement', 'message') or coalesce(p_urgency, 'normal') not in ('low', 'normal', 'high')
    or v_title is null or length(v_title) not between 3 and 140 or v_details is null or length(v_details) > 4000
    or length(v_area) > 120 or length(v_expected) > 2000 or length(v_steps) > 4000
    or (v_link is not null and (length(v_link) > 500 or v_link !~ '^https://[^[:space:]]+$')) then
    raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  if (select count(*) from app_private.feature_requests x where x.requester_id = actor.id
      and x.created_at > statement_timestamp() - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'feature_request_limit'; end if;

  insert into app_private.feature_requests(id, organization_id, term_id, requester_id, unit_id, kind, source, title, details, area, urgency,
    link_url, bug_expected, bug_steps, device_info, page_url, client_key)
  values (p_key, actor.organization_id, p_term_id, actor.id, app_private.feature_request_head_unit(p_term_id, actor.id),
    p_kind, case when p_kind = 'message' then 'message' else 'portal' end, v_title, v_details, v_area, coalesce(p_urgency, 'normal'),
    v_link, v_expected, v_steps, v_device, v_page, p_key)
  returning * into r;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by)
  values (p_term_id, r.id, null, 'new', actor.id);
  perform app_private.feature_request_attach(r, null, actor.id, p_images);
  return app_private.feature_request_detail(r, dev, actor.id);
end;
$$;

commit;

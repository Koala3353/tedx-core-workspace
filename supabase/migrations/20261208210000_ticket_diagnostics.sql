-- Technical details on every ticket (owner request, 2026-12-08): "does the dev report/feature message include
-- device stats and whatever logs or needed info with it? if not, add it."
--
-- Every ticket kind (bug, feature, improvement, message) may now carry a structured diagnostics object built in
-- the browser (src/lib/diagnostics.ts): app build, device and browser basics, and, unless the person switched them
-- off, the last client errors, failed calls, route trail and console messages. The form lists all of it before
-- sending ("Technical details included").
--
--   Column:   app_private.feature_requests.diagnostics jsonb, null or a JSON object of at most 32 KB (as text).
--   Create:   create_feature_request gains p_diagnostics jsonb default null (last, so older callers keep working).
--             Anything that is not an object is dropped; an object over 32 KB is refused (22023). Emails and
--             JWT-looking tokens are removed again here. The server adds account.committee (the code of the
--             committee the sender is deployed to) so the browser never has to send it.
--   Read:     the detail (read_feature_request, which only the requester and developers can open) returns
--             diagnostics. The inbox summary does not.
-- Unchanged: who may send, rate limit, idempotency, permissions, grants (re-granted for the new signature).
begin;

alter table app_private.feature_requests
  add column diagnostics jsonb constraint feature_requests_diagnostics_check
    check (diagnostics is null or (jsonb_typeof(diagnostics) = 'object' and length(diagnostics::text) <= 32768));

update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
where source_key = 'app_private.feature_requests';

-- Diagnostics as stored: an object, scrubbed of emails and tokens, with the sender's committee code. Null when absent.
create function app_private.feature_request_diagnostics(p jsonb, p_term uuid, p_membership uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_text text; v_committee text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  v_text := p::text;
  if length(v_text) > 32768 then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  -- Inside JSON strings these patterns never include quotes or backslashes, so the text stays valid JSON.
  v_text := regexp_replace(v_text, '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+', '[email]', 'g');
  v_text := regexp_replace(v_text, 'eyJ[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]+){0,2}', '[token]', 'g');
  v := v_text::jsonb;
  select u.code into v_committee from public.unit_memberships d join public.org_units u on u.id = d.unit_id and u.archived_at is null
  where d.term_id = p_term and d.term_membership_id = p_membership and d.status = 'active'
    and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
  order by (d.deployment_type = 'head') desc, u.code, u.id limit 1;
  v := jsonb_set(v, '{account}', coalesce(case when jsonb_typeof(v->'account') = 'object' then v->'account' end, '{}'::jsonb)
    || jsonb_build_object('committee', v_committee));
  if length(v::text) > 32768 then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  return v;
end;
$$;
revoke all on function app_private.feature_request_diagnostics(jsonb, uuid, uuid) from public, anon, authenticated, service_role;

-- As 20261208160000, plus 'diagnostics'.
create or replace function app_private.feature_request_detail(r app_private.feature_requests, p_developer boolean, p_actor uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.feature_request_summary(r, p_developer) || jsonb_build_object(
    'details', r.details, 'linkUrl', r.link_url,
    'bug', case when r.kind = 'bug' then jsonb_build_object('expected', r.bug_expected, 'steps', r.bug_steps,
        'device', r.device_info, 'pageUrl', r.page_url)
      when r.kind = 'message' and (r.device_info is not null or r.page_url is not null) then jsonb_build_object('expected', null, 'steps', null,
        'device', r.device_info, 'pageUrl', r.page_url) end,
    'diagnostics', r.diagnostics,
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

-- A new trailing parameter changes the signature: drop the old one so named calls are never ambiguous.
drop function public.create_feature_request(uuid, text, text, text, text, text, text, uuid, jsonb, jsonb);

-- As 20261208160000, plus p_diagnostics.
create function public.create_feature_request(p_term_id uuid, p_kind text, p_title text, p_details text,
  p_area text default null, p_urgency text default 'normal', p_link_url text default null, p_key uuid default null,
  p_bug jsonb default null, p_images jsonb default '[]'::jsonb, p_diagnostics jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; r app_private.feature_requests; dev boolean;
  v_title text; v_details text; v_area text; v_link text; v_expected text; v_steps text; v_device text; v_page text; v_diag jsonb;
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
  v_diag := app_private.feature_request_diagnostics(p_diagnostics, p_term_id, actor.id);
  if (select count(*) from app_private.feature_requests x where x.requester_id = actor.id
      and x.created_at > statement_timestamp() - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'feature_request_limit'; end if;

  insert into app_private.feature_requests(id, organization_id, term_id, requester_id, unit_id, kind, source, title, details, area, urgency,
    link_url, bug_expected, bug_steps, device_info, page_url, client_key, diagnostics)
  values (p_key, actor.organization_id, p_term_id, actor.id, app_private.feature_request_head_unit(p_term_id, actor.id),
    p_kind, case when p_kind = 'message' then 'message' else 'portal' end, v_title, v_details, v_area, coalesce(p_urgency, 'normal'),
    v_link, v_expected, v_steps, v_device, v_page, p_key, v_diag)
  returning * into r;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by)
  values (p_term_id, r.id, null, 'new', actor.id);
  perform app_private.feature_request_attach(r, null, actor.id, p_images);
  return app_private.feature_request_detail(r, dev, actor.id);
end;
$$;
revoke all on function public.create_feature_request(uuid, text, text, text, text, text, text, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.create_feature_request(uuid, text, text, text, text, text, text, uuid, jsonb, jsonb, jsonb) to authenticated;

do $$
begin
  if not exists(select 1 from app_private.disposition_sources s where s.source_key = 'app_private.feature_requests'
      and s.structure_hash = app_private.disposition_structure(s.source_key)) then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed';
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

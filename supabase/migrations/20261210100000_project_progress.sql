-- Project progress for the adviser (feature request 3765520a, 2026-12-09): "Prof X handles TEDxAteneo
-- and it would be best if he is updated on ... progress of the topic: inception, finalization,
-- shortlisting of speakers, screening and confirmation ... also a text area where we can add stuff too."
--
-- Five fixed stages per term (status, target date, short note) plus dated free-text updates.
--  * read:  every core member of the term.
--  * write: full admins and the heads of Talent Recruitment (TALREC) and Programs and Activities (PROGACT).
--  * share: full admins create, copy or turn off one read-only link per term. Anyone holding the
--           link (the adviser) sees the stages and the latest updates through
--           public.read_shared_progress, without signing in. The token is 64 hex characters
--           (two random UUIDs, as for crew check-in) and is kept so admins can copy the link again.
-- Tables live in app_private with RLS forced and every privilege revoked; only the SECURITY DEFINER
-- functions below reach them. Commands are idempotent per request id and edits check the row version.
-- Removing an update archives it; nothing is hard-deleted.
begin;

create table app_private.progress_stages (
  term_id uuid not null references public.terms(id),
  stage text not null check(stage in ('topic_inception', 'topic_finalization', 'speaker_shortlisting', 'speaker_screening', 'speaker_confirmation')),
  status text not null default 'not_started' check(status in ('not_started', 'in_progress', 'done')),
  target_on date,
  note text check(note is null or (note = btrim(note) and length(note) between 1 and 500)),
  version integer not null default 1 check(version > 0),
  updated_at timestamptz not null default statement_timestamp(),
  updated_by uuid not null references public.term_memberships(id),
  primary key(term_id, stage)
);
create index progress_stages_updated_by on app_private.progress_stages(updated_by);

create table app_private.progress_updates (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  body text not null check(body = btrim(body) and length(body) between 1 and 2000),
  archived_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  created_by uuid not null references public.term_memberships(id)
);
create index progress_updates_term on app_private.progress_updates(term_id, created_at desc) where archived_at is null;
create index progress_updates_created_by on app_private.progress_updates(created_by);

create table app_private.progress_share_links (
  term_id uuid primary key references public.terms(id),
  token text not null unique check(token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default statement_timestamp(),
  created_by uuid not null references public.term_memberships(id)
);
create index progress_share_links_created_by on app_private.progress_share_links(created_by);

do $$
declare relation text;
begin
  foreach relation in array array['progress_stages', 'progress_updates', 'progress_share_links'] loop
    execute format('alter table app_private.%I enable row level security', relation);
    execute format('alter table app_private.%I force row level security', relation);
    execute format('revoke all on app_private.%I from public, anon, authenticated, service_role', relation);
    execute format('create trigger turnover_freeze_guard before insert or update or delete on app_private.%I
      for each row execute function app_private.turnover_frozen_guard()', relation);
  end loop;
end $$;

-- Full admins and the TALREC and PROGACT heads.
create function app_private.progress_editor(p_term uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.full_admin(p_term) or exists(select 1 from public.org_units u
    where u.term_id = p_term and u.archived_at is null and u.code in ('TALREC', 'PROGACT')
      and coalesce(public.has_capability(p_term, 'committee.manage', u.id), false))
$$;

-- All five stages in order and the latest 30 updates, with author names (never emails or ids).
create function app_private.progress_json(p_term uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'stages', (select jsonb_agg(jsonb_build_object('stage', k.stage, 'status', coalesce(s.status, 'not_started'),
        'targetOn', s.target_on, 'note', s.note, 'version', coalesce(s.version, 0), 'updatedAt', s.updated_at,
        'updatedBy', (select m.display_name from public.term_memberships tm join public.members m on m.id = tm.member_id where tm.id = s.updated_by))
        order by k.n)
      from unnest(array['topic_inception', 'topic_finalization', 'speaker_shortlisting', 'speaker_screening', 'speaker_confirmation'])
        with ordinality k(stage, n)
      left join app_private.progress_stages s on s.term_id = p_term and s.stage = k.stage),
    'updates', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'createdAt', x.created_at, 'author', x.author, 'mine', x.mine)
        order by x.created_at desc, x.id)
      from (select u.id, u.body, u.created_at, m.display_name author, u.created_by = public.current_term_membership(p_term) mine
          from app_private.progress_updates u
          join public.term_memberships tm on tm.id = u.created_by join public.members m on m.id = tm.member_id
          where u.term_id = p_term and u.archived_at is null order by u.created_at desc, u.id limit 30) x), '[]'::jsonb),
    'refreshedAt', statement_timestamp())
$$;

-- Members: the progress, what they may do, and (admins only) the share link.
create function public.read_project_progress(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare link app_private.progress_share_links; admin boolean;
begin
  perform app_private.request_actor(p_term_id, false);
  admin := app_private.full_admin(p_term_id);
  if admin then select * into link from app_private.progress_share_links where term_id = p_term_id; end if;
  return app_private.progress_json(p_term_id) || jsonb_build_object(
    'canEdit', app_private.progress_editor(p_term_id), 'canShare', admin,
    'share', case when admin and link.token is not null then jsonb_build_object('token', link.token, 'createdAt', link.created_at) end);
end;
$$;

-- The adviser's read-only view. Null for an unknown or turned-off link.
create function public.read_shared_progress(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare link app_private.progress_share_links; event text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into link from app_private.progress_share_links where token = p_token;
  if not found then return null; end if;
  select o.name into event from public.terms t join public.organizations o on o.id = t.organization_id where t.id = link.term_id;
  return (app_private.progress_json(link.term_id) - 'updates') || jsonb_build_object('event', event,
    'updates', coalesce((select jsonb_agg(u - 'id' - 'mine') from jsonb_array_elements(app_private.progress_json(link.term_id)->'updates') u), '[]'::jsonb));
end;
$$;

-- Set one stage. p_values: {status, targetOn (YYYY-MM-DD or null), note (or null)}.
-- p_expected_version is 0 for a stage nobody has touched yet.
create function public.save_progress_stage(p_term_id uuid, p_stage text, p_values jsonb, p_expected_version integer, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; prior jsonb; payload jsonb; s app_private.progress_stages;
  v_status text; v_target date; v_note text;
begin
  actor := app_private.request_actor(p_term_id, true);
  if not app_private.progress_editor(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  payload := jsonb_build_array(p_stage, p_values, p_expected_version);
  prior := app_private.portal_command_prior(p_term_id, 'save_progress_stage', p_request_id, payload);
  if prior is not null then return prior; end if;
  if p_stage is null or p_stage not in ('topic_inception', 'topic_finalization', 'speaker_shortlisting', 'speaker_screening', 'speaker_confirmation')
    or p_values is null or jsonb_typeof(p_values) <> 'object' or p_expected_version is null or p_expected_version < 0
    or exists(select 1 from jsonb_object_keys(p_values) k where k not in ('status', 'targetOn', 'note'))
    or coalesce(p_values->>'status', '') not in ('not_started', 'in_progress', 'done')
    or (p_values ? 'targetOn' and jsonb_typeof(p_values->'targetOn') <> 'null'
      and (jsonb_typeof(p_values->'targetOn') <> 'string' or p_values->>'targetOn' !~ '^\d{4}-\d{2}-\d{2}$'))
    or (p_values ? 'note' and jsonb_typeof(p_values->'note') not in ('string', 'null')) then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  v_status := p_values->>'status';
  begin v_target := (p_values->>'targetOn')::date;
  exception when others then raise exception using errcode = '22023', message = 'command_validation_failed'; end;
  v_note := nullif(btrim(coalesce(p_values->>'note', ''), E' \t\r\n'), '');
  if coalesce(length(v_note), 0) > 500 then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('progress_stage:' || p_term_id::text || p_stage, 0));
  select * into s from app_private.progress_stages where term_id = p_term_id and stage = p_stage for update;
  if coalesce(s.version, 0) is distinct from p_expected_version then
    raise exception using errcode = '40001', message = 'command_stale_version'; end if;
  insert into app_private.progress_stages as x(term_id, stage, status, target_on, note, updated_by)
    values (p_term_id, p_stage, v_status, v_target, v_note, actor.id)
    on conflict (term_id, stage) do update set status = excluded.status, target_on = excluded.target_on, note = excluded.note,
      version = x.version + 1, updated_at = statement_timestamp(), updated_by = excluded.updated_by
    returning * into s;
  return app_private.portal_command_finish(p_term_id, 'save_progress_stage', p_request_id, payload,
    jsonb_build_object('stage', s.stage, 'status', s.status, 'targetOn', s.target_on, 'note', s.note, 'version', s.version,
      'updatedAt', s.updated_at, 'updatedBy', (select m.display_name from public.members m where m.id = actor.member_id)));
end;
$$;

-- Post an update (p_update_id null, p_body set) or remove one (p_update_id set, p_body null).
-- Editors can post; the author or a full admin can remove. Returns the whole progress.
create function public.save_progress_update(p_term_id uuid, p_update_id uuid, p_body text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; prior jsonb; payload jsonb; v_body text; u app_private.progress_updates;
begin
  actor := app_private.request_actor(p_term_id, true);
  if not app_private.progress_editor(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  payload := jsonb_build_array(p_update_id, p_body);
  prior := app_private.portal_command_prior(p_term_id, 'save_progress_update', p_request_id, payload);
  if prior is not null then return prior; end if;
  if p_update_id is null then
    v_body := btrim(coalesce(p_body, ''), E' \t\r\n');
    if length(v_body) not between 1 and 2000 then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
    insert into app_private.progress_updates(term_id, body, created_by) values (p_term_id, v_body, actor.id);
  else
    if p_body is not null then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
    select * into u from app_private.progress_updates where id = p_update_id and term_id = p_term_id and archived_at is null for update;
    if not found then raise exception using errcode = '40001', message = 'command_stale_version'; end if;
    if u.created_by <> actor.id and not app_private.full_admin(p_term_id) then
      raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
    update app_private.progress_updates set archived_at = statement_timestamp() where id = u.id;
  end if;
  return app_private.portal_command_finish(p_term_id, 'save_progress_update', p_request_id, payload, app_private.progress_json(p_term_id));
end;
$$;

-- Create a new adviser link (any old one stops working) or, with p_enabled false, turn it off.
create function public.set_progress_link(p_term_id uuid, p_enabled boolean, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; prior jsonb; payload jsonb; link app_private.progress_share_links;
begin
  actor := app_private.request_actor(p_term_id, true);
  if not app_private.full_admin(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_enabled is null then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  payload := jsonb_build_array(p_enabled);
  prior := app_private.portal_command_prior(p_term_id, 'set_progress_link', p_request_id, payload);
  if prior is not null then return prior; end if;
  perform pg_advisory_xact_lock(hashtextextended('progress_link:' || p_term_id::text, 0));
  if p_enabled then
    insert into app_private.progress_share_links as x(term_id, token, created_by)
      values (p_term_id, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), actor.id)
      on conflict (term_id) do update set token = excluded.token, created_at = statement_timestamp(), created_by = excluded.created_by
      returning * into link;
  else
    delete from app_private.progress_share_links where term_id = p_term_id;
  end if;
  return app_private.portal_command_finish(p_term_id, 'set_progress_link', p_request_id, payload,
    jsonb_build_object('share', case when p_enabled then jsonb_build_object('token', link.token, 'createdAt', link.created_at) end));
end;
$$;

revoke all on function app_private.progress_editor(uuid), app_private.progress_json(uuid),
  public.read_project_progress(uuid), public.read_shared_progress(text),
  public.save_progress_stage(uuid, text, jsonb, integer, uuid), public.save_progress_update(uuid, uuid, text, uuid),
  public.set_progress_link(uuid, boolean, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.read_project_progress(uuid), public.save_progress_stage(uuid, text, jsonb, integer, uuid),
  public.save_progress_update(uuid, uuid, text, uuid), public.set_progress_link(uuid, boolean, uuid) to authenticated;
grant execute on function public.read_shared_progress(text) to anon, authenticated;

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
select 'app_private.' || v.t, 'operational', 'term', v.k,
  format('select app_private.disposition_key(''app_private.%s'',array[%s]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',%s,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.%s x where x.term_id=$1', v.t, v.e, v.h, v.t),
  app_private.disposition_structure('app_private.' || v.t), false
from (values
  ('progress_stages', array['term_id', 'stage'], 'x.term_id::text,x.stage', 'null::uuid'),
  ('progress_updates', array['id'], 'x.id::text', 'x.id'),
  ('progress_share_links', array['term_id'], 'x.term_id::text', 'null::uuid')) v(t, k, e, h);

do $$
begin
  -- Only these three: the catalog already lags elsewhere (work_items, handoff_revisions,
  -- handoff_receipts, request_types drifted; tedx_assist_usage was never added), which is a separate fix.
  if exists(select 1 from unnest(array['app_private.progress_stages', 'app_private.progress_updates', 'app_private.progress_share_links']) t
      where not exists(select 1 from app_private.disposition_sources s where s.source_key = t and s.structure_hash = app_private.disposition_structure(t))) then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed',
      detail = 'A project progress table is missing from app_private.disposition_sources.';
  end if;
end $$;

commit;

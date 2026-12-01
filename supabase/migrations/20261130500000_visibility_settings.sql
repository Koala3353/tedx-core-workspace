-- Visibility and security settings (owner request, round 10): "allow settings for core heads/pms to set
-- which details in the calendar a regular core member can see etc. ... not only for calendars."
-- Plan: email-previews/round10/visibility-plan.md
--
-- Settings (no row = default = today's behaviour, so nothing changes until someone edits):
--   calendar.outside   what people outside a committee see of its committee-only events
--                      hidden (default) | busy | title | full           org default + per committee
--   calendar.location  who sees where an event is                       org default + per committee
--   calendar.notes     who sees an event's description                  org default + per committee
--                      everyone (default) | committee | heads
--   A committee value of 'inherit' follows the whole-team value.
--   A committee may only be STRICTER than the whole team (owner decision): save_visibility_setting
--   rejects a looser committee value (22023 visibility_looser_than_team), and the value in force is
--   always the stricter of the team and committee values, so a later team change cannot be loosened.
--   The shared Google Calendar sync (edge function calendar-sync, claim in public.calendar_sync_job)
--   already sends only the title and times of all-team events, never location or notes, and titles
--   of all-team events are never hidden by these settings, so it needs no change.
--   people.contacts    who sees Messenger, Telegram, phone and other contact in People (org only)
--                      everyone (default) | committee | heads
-- Who can change what: full admins (admin.configure + roles.manage) change org values and any
-- committee; committee heads (committee.manage on that unit) change their committee only.
-- Who is never redacted: full admins, heads of the event's committee, the event's editor and owner.
--
-- Enforcement is on the server, in the reads themselves:
-- hiddenBy on a row: 'committee' (the viewer's own committee head), 'owner' (the head of the event's
-- committee, for other committees' events) or 'org' (the admins).
--  * app_private.calendar_rows (read_calendar, read_calendar_event) is wrapped like room bookings
--    did: local events pass through calendar_redact (blanks location/description and lists them in
--    "redacted"); other committees' events are added by calendar_outside_rows only when
--    calendar.outside is not "hidden" ("busy" blocks have no title, place, notes or export).
--  * search_workspace: the event subtitle (the location) goes through calendar_location_for.
--    Outside events stay out of search (search keeps the original calendar_visible rule).
--  * public.read_people_directory is wrapped; contact fields are nulled per people.contacts.
-- Changes are audited in app_private.visibility_setting_changes (append only).
begin;

create table app_private.visibility_settings (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  unit_id uuid references public.org_units(id),
  setting_key text not null check (setting_key in ('calendar.outside', 'calendar.location', 'calendar.notes', 'people.contacts')),
  value text not null check (value ~ '^[a-z]{1,20}$'),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default statement_timestamp(),
  updated_by uuid not null references public.term_memberships(id),
  constraint visibility_settings_one unique nulls not distinct (term_id, unit_id, setting_key)
);
create index visibility_settings_unit on app_private.visibility_settings(unit_id);
create index visibility_settings_updated_by on app_private.visibility_settings(updated_by);

create table app_private.visibility_setting_changes (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  unit_id uuid references public.org_units(id),
  setting_key text not null,
  old_value text not null,
  new_value text not null,
  actor_id uuid not null references public.term_memberships(id),
  actor_name text not null,
  request_id uuid not null,
  changed_at timestamptz not null default statement_timestamp()
);
create index visibility_setting_changes_term on app_private.visibility_setting_changes(term_id, changed_at desc);
create index visibility_setting_changes_unit on app_private.visibility_setting_changes(unit_id);
create index visibility_setting_changes_actor on app_private.visibility_setting_changes(actor_id);

alter table app_private.visibility_settings enable row level security;
alter table app_private.visibility_settings force row level security;
alter table app_private.visibility_setting_changes enable row level security;
alter table app_private.visibility_setting_changes force row level security;
revoke all on app_private.visibility_settings, app_private.visibility_setting_changes from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.visibility_settings
  for each row execute function app_private.turnover_frozen_guard();
create trigger turnover_freeze_guard before insert or update or delete on app_private.visibility_setting_changes
  for each row execute function app_private.turnover_frozen_guard();
-- History rows are never edited. Deletes stay possible for retention (disposition).
create trigger immutable_visibility_history before update on app_private.visibility_setting_changes
  for each row execute function app_private.request_history_guard();

-- ---------- catalog and lookups ----------

create function app_private.visibility_catalog()
returns table(setting_key text, choices text[], default_value text, per_committee boolean, ord integer)
language sql immutable set search_path = '' as $$
  select * from (values
    ('calendar.outside', array['hidden', 'busy', 'title', 'full'], 'hidden', true, 1),
    ('calendar.location', array['everyone', 'committee', 'heads'], 'everyone', true, 2),
    ('calendar.notes', array['everyone', 'committee', 'heads'], 'everyone', true, 3),
    ('people.contacts', array['everyone', 'committee', 'heads'], 'everyone', false, 4)
  ) v(setting_key, choices, default_value, per_committee, ord)
$$;

-- How much a value shows: 0 is the strictest choice of its setting.
create function app_private.visibility_openness(p_value text) returns integer
language sql immutable set search_path = '' as $$
  select case p_value when 'hidden' then 0 when 'busy' then 1 when 'title' then 2 when 'full' then 3
    when 'heads' then 0 when 'committee' then 1 when 'everyone' then 2 end
$$;

-- The whole-team value: the org row, else the default.
create function app_private.visibility_team_value(p_term uuid, p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select s.value from app_private.visibility_settings s where s.term_id = p_term and s.unit_id is null and s.setting_key = p_key),
    (select c.default_value from app_private.visibility_catalog() c where c.setting_key = p_key))
$$;

-- The committee's own value when it is stricter than the team value, else the team value.
-- A committee row holding 'inherit' means "use the whole-team value".
create function app_private.visibility_value(p_term uuid, p_unit uuid, p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select case when c.value is not null and app_private.visibility_openness(c.value) < app_private.visibility_openness(t.value) then c.value else t.value end
  from (select app_private.visibility_team_value(p_term, p_key) as value) t
  left join lateral (select s.value from app_private.visibility_settings s where p_unit is not null and s.term_id = p_term
    and s.unit_id = p_unit and s.setting_key = p_key and s.value <> 'inherit') c on true
$$;

-- Who set the value in force: 'committee', 'org', or null for the default.
create function app_private.visibility_source(p_term uuid, p_unit uuid, p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_unit is not null and exists(select 1 from app_private.visibility_settings s where s.term_id = p_term and s.unit_id = p_unit
      and s.setting_key = p_key and s.value <> 'inherit'
      and app_private.visibility_openness(s.value) < app_private.visibility_openness(app_private.visibility_team_value(p_term, p_key))) then 'committee'
    when exists(select 1 from app_private.visibility_settings s where s.term_id = p_term and s.unit_id is null and s.setting_key = p_key) then 'org'
  end
$$;

-- The caller is currently deployed in the committee.
create function app_private.visibility_in_unit(p_term uuid, p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_unit is not null and exists(select 1 from public.unit_memberships d join public.org_units u on u.id = d.unit_id
    where d.term_membership_id = public.current_term_membership(p_term) and d.unit_id = p_unit and d.status = 'active'
      and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp() and u.archived_at is null)
$$;

-- Full admins, or heads of that committee.
create function app_private.visibility_head(p_term uuid, p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.full_admin(p_term)
    or (p_unit is not null and coalesce(public.has_capability(p_term, 'committee.manage', p_unit), false))
$$;

-- A live committee in this term.
create function app_private.visibility_unit(p_term uuid, p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.org_units u where u.id = p_unit and u.term_id = p_term and u.archived_at is null)
$$;

-- ---------- calendar ----------

-- May the caller see this event's location ('location') or description ('notes')?
create function app_private.calendar_field_shown(w public.work_items, e public.calendar_events, p_field text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare level text;
begin
  if not exists(select 1 from app_private.visibility_settings s where s.term_id = w.term_id and s.setting_key = 'calendar.' || p_field) then
    return true; end if;
  level := app_private.visibility_value(w.term_id, w.lead_unit_id, 'calendar.' || p_field);
  if level = 'everyone' then return true; end if;
  if app_private.visibility_head(w.term_id, w.lead_unit_id)
    or exists(select 1 from public.term_memberships tm where tm.id = public.current_term_membership(w.term_id) and tm.member_id = w.owner_member_id)
    or app_private.calendar_editor(w.term_id, e.visibility, w.lead_unit_id, w.owner_member_id) then
    return true; end if;
  -- An all-team event has no committee, so "its committee" is everyone.
  if level = 'committee' then return w.lead_unit_id is null or app_private.visibility_in_unit(w.term_id, w.lead_unit_id); end if;
  return false;
end;
$$;

-- Location as the caller may see it (search subtitle).
create function app_private.calendar_location_for(w public.work_items, e public.calendar_events) returns text
language sql stable security definer set search_path = '' as $$
  select case when app_private.calendar_field_shown(w, e, 'location') then e.location else '' end
$$;

-- Redact one calendar row. Only local events carry free-text location and notes.
create function app_private.calendar_redact(p_term uuid, r jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w public.work_items; e public.calendar_events; hidden text[] := '{}';
begin
  if r->>'source' is distinct from 'local'
    or not exists(select 1 from app_private.visibility_settings s where s.term_id = p_term and s.setting_key in ('calendar.location', 'calendar.notes')) then
    return r || jsonb_build_object('detail', 'full', 'redacted', '[]'::jsonb, 'hiddenBy', null);
  end if;
  select * into w from public.work_items where id = split_part(r->>'key', ':', 2)::uuid and term_id = p_term;
  select * into e from public.calendar_events where work_item_id = w.id;
  if e.work_item_id is null then return r || jsonb_build_object('detail', 'full', 'redacted', '[]'::jsonb, 'hiddenBy', null); end if;
  if coalesce(r->>'location', '') <> '' and not app_private.calendar_field_shown(w, e, 'location') then
    r := jsonb_set(r, '{location}', '""'); hidden := array_append(hidden, 'location'); end if;
  if coalesce(r->>'description', '') <> '' and not app_private.calendar_field_shown(w, e, 'notes') then
    r := jsonb_set(r, '{description}', '""'); hidden := array_append(hidden, 'description'); end if;
  return r || jsonb_build_object('detail', 'full', 'redacted', to_jsonb(hidden),
    'hiddenBy', case when cardinality(hidden) = 0 then null
      when app_private.visibility_source(p_term, w.lead_unit_id, 'calendar.location') = 'committee'
        or app_private.visibility_source(p_term, w.lead_unit_id, 'calendar.notes') = 'committee' then 'committee' else 'org' end);
end;
$$;

-- Other committees' committee-only events the caller may now see because of calendar.outside.
-- Never restricted events, never events the caller already sees.
create function app_private.calendar_outside_rows(p_term uuid) returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w public.work_items; e public.calendar_events; level text; hidden text[];
begin
  if not exists(select 1 from app_private.visibility_settings s where s.term_id = p_term and s.setting_key = 'calendar.outside' and s.value <> 'hidden')
    or not coalesce(public.has_capability(p_term, 'workspace.read'), false)
    or not exists(select 1 from public.term_memberships tm where tm.id = public.current_term_membership(p_term) and tm.membership_kind = 'core') then
    return; end if;
  for w in select wi.* from public.work_items wi join public.calendar_events ce on ce.work_item_id = wi.id
    where wi.term_id = p_term and wi.archived_at is null and wi.kind = 'announcement' and ce.visibility = 'unit' and wi.lead_unit_id is not null
  loop
    select * into e from public.calendar_events where work_item_id = w.id;
    if app_private.calendar_visible(w, e) then continue; end if;
    level := app_private.visibility_value(p_term, w.lead_unit_id, 'calendar.outside');
    if level = 'hidden' or (level = 'busy' and e.state = 'cancelled') then continue; end if;
    if app_private.visibility_head(p_term, w.lead_unit_id) then level := 'full'; end if;
    hidden := case when level = 'busy' then array['title'] else '{}'::text[] end;
    if e.location <> '' and (level <> 'full' or not app_private.calendar_field_shown(w, e, 'location')) then hidden := array_append(hidden, 'location'); end if;
    if e.description <> '' and (level <> 'full' or not app_private.calendar_field_shown(w, e, 'notes')) then hidden := array_append(hidden, 'description'); end if;
    return next jsonb_build_object('key', 'local:' || w.id, 'version', w.version,
      'title', case when level = 'busy' then 'Busy' else e.title end,
      'description', case when 'description' = any(hidden) then '' else e.description end,
      'location', case when 'location' = any(hidden) then '' else e.location end,
      'visibility', 'unit', 'unitId', w.lead_unit_id, 'allDay', e.all_day, 'startOn', e.start_on, 'endOn', e.end_on,
      'startsAt', e.starts_at, 'endsAt', e.ends_at, 'state', e.state, 'updatedAt', w.updated_at, 'source', 'local', 'href', null,
      'canEdit', app_private.calendar_editor(p_term, e.visibility, w.lead_unit_id, w.owner_member_id),
      'exportAllowed', false, 'detail', level, 'redacted', to_jsonb(hidden),
      'hiddenBy', case when cardinality(hidden) = 0 then null
        when app_private.visibility_source(p_term, w.lead_unit_id, 'calendar.outside') = 'committee' then 'owner' else 'org' end);
  end loop;
end;
$$;

alter function app_private.calendar_rows(uuid) rename to calendar_rows_before_visibility;
create function app_private.calendar_rows(term uuid) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.calendar_redact(term, r) from app_private.calendar_rows_before_visibility(term) r
  union all
  select r from app_private.calendar_outside_rows(term) r
$$;

-- Search: the event subtitle is the location; send it through the same rule.
do $$
declare def text;
begin
  if to_regprocedure('public.search_workspace(uuid,text,integer,text[])') is null then return; end if;
  def := pg_get_functiondef('public.search_workspace(uuid,text,integer,text[])'::regprocedure);
  if strpos(def, 'e.location as sub') = 0 then
    raise exception using errcode = '55000', message = 'visibility_search_patch_missing',
      detail = 'search_workspace no longer selects e.location as sub; patch the event subtitle by hand.';
  end if;
  -- Load pg_trgm in this session so its SET clause (pg_trgm.word_similarity_threshold) is a real parameter.
  perform extensions.similarity('a', 'a');
  execute replace(def, 'e.location as sub', 'app_private.calendar_location_for(w,e) as sub');
end $$;

-- ---------- people ----------

alter function public.read_people_directory(uuid) rename to read_people_directory_before_visibility;
alter function public.read_people_directory_before_visibility(uuid) set schema app_private;
revoke all on function app_private.read_people_directory_before_visibility(uuid) from public, anon, authenticated, service_role;

create function public.read_people_directory(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare base jsonb; level text; viewer public.term_memberships; fields text[] := array['phone', 'externalContact', 'messenger', 'telegram'];
begin
  base := app_private.read_people_directory_before_visibility(p_term_id);
  if base is null or jsonb_typeof(base) <> 'array' then return base; end if;
  level := app_private.visibility_value(p_term_id, null, 'people.contacts');
  if level = 'everyone' or app_private.full_admin(p_term_id) or exists(select 1 from public.org_units u
      where u.term_id = p_term_id and u.archived_at is null and coalesce(public.has_capability(p_term_id, 'committee.manage', u.id), false)) then
    return base; end if;
  select * into viewer from public.term_memberships where id = public.current_term_membership(p_term_id);
  return (select coalesce(jsonb_agg(case
      when (x.p->>'id') = viewer.member_id::text then x.p
      when level = 'committee' and exists(
        select 1 from public.unit_memberships a
        join public.unit_memberships b on b.unit_id = a.unit_id
        join public.term_memberships tm on tm.id = b.term_membership_id and tm.term_id = p_term_id
        join public.org_units u on u.id = a.unit_id and u.archived_at is null
        where a.term_membership_id = viewer.id and a.status = 'active' and a.effective_from <= statement_timestamp() and a.effective_to > statement_timestamp()
          and b.status = 'active' and b.effective_from <= statement_timestamp() and b.effective_to > statement_timestamp()
          and tm.member_id::text = x.p->>'id') then x.p
      else x.p || jsonb_build_object('phone', null, 'externalContact', null, 'messenger', null, 'telegram', null,
        'hidden', coalesce((select jsonb_agg(f) from unnest(fields) f where jsonb_typeof(x.p->f) = 'string'), '[]'::jsonb), 'hiddenBy', 'org')
    end order by x.ord), '[]'::jsonb)
    from jsonb_array_elements(base) with ordinality x(p, ord));
end;
$$;

-- ---------- settings read and write ----------

create function public.read_visibility_settings(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare admin boolean; units uuid[];
begin
  perform app_private.request_actor(p_term_id, false);
  admin := app_private.full_admin(p_term_id);
  select coalesce(array_agg(u.id), '{}') into units from public.org_units u
    where u.term_id = p_term_id and u.archived_at is null
      and (admin or coalesce(public.has_capability(p_term_id, 'committee.manage', u.id), false));
  if not admin and cardinality(units) = 0 then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  return jsonb_build_object(
    'canManageOrg', admin,
    'catalog', (select jsonb_agg(jsonb_build_object('key', c.setting_key, 'choices', to_jsonb(c.choices), 'default', c.default_value,
      'perCommittee', c.per_committee) order by c.ord) from app_private.visibility_catalog() c),
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) order by u.name, u.id)
      from public.org_units u where u.id = any(units)), '[]'::jsonb),
    -- Org values are shown to heads read-only, so they know what their committee inherits.
    'values', coalesce((select jsonb_agg(jsonb_build_object('unitId', s.unit_id, 'key', s.setting_key, 'value', s.value,
      'version', s.version, 'updatedAt', s.updated_at) order by s.unit_id nulls first, s.setting_key)
      from app_private.visibility_settings s where s.term_id = p_term_id and (s.unit_id is null or s.unit_id = any(units))), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(h.j order by h.changed_at desc, h.id) from (
      select c.id, c.changed_at, jsonb_build_object('id', c.id, 'unitId', c.unit_id, 'key', c.setting_key, 'from', c.old_value,
        'to', c.new_value, 'by', c.actor_name, 'at', c.changed_at) j
      from app_private.visibility_setting_changes c
      where c.term_id = p_term_id and (c.unit_id is null or c.unit_id = any(units))
      order by c.changed_at desc, c.id limit 50) h), '[]'::jsonb),
    'refreshedAt', statement_timestamp());
end;
$$;

-- Set one value for the whole team (p_unit_id null, full admins) or one committee (its heads,
-- full admins). p_expected_version is 0 when the scope has no row yet. Idempotent per request id.
create function public.save_visibility_setting(p_term_id uuid, p_unit_id uuid, p_key text, p_value text,
  p_expected_version integer, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; cat record; s app_private.visibility_settings; prior jsonb; payload jsonb; old_value text; who text;
begin
  actor := app_private.request_actor(p_term_id, true);
  if app_private.disposition_replay_required(p_term_id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  select * into cat from app_private.visibility_catalog() c where c.setting_key = p_key;
  if not found or p_value is null or not (p_value = any(cat.choices) or (p_value = 'inherit' and p_unit_id is not null))
    or (p_unit_id is not null and not cat.per_committee)
    or p_expected_version is null or p_expected_version < 0 then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  if p_unit_id is null then
    if not app_private.full_admin(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  elsif not app_private.visibility_unit(p_term_id, p_unit_id) or not app_private.visibility_head(p_term_id, p_unit_id) then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  -- A committee may only be stricter than the whole team (equal is fine).
  if p_unit_id is not null and p_value <> 'inherit'
    and app_private.visibility_openness(p_value) > app_private.visibility_openness(app_private.visibility_team_value(p_term_id, p_key)) then
    raise exception using errcode = '22023', message = 'visibility_looser_than_team',
      detail = 'Committees can only make this stricter than the whole-team setting.'; end if;
  payload := jsonb_build_array(p_unit_id, p_key, p_value, p_expected_version);
  prior := app_private.portal_command_prior(p_term_id, 'save_visibility_setting', p_request_id, payload);
  if prior is not null then return prior; end if;
  perform pg_advisory_xact_lock(hashtextextended('visibility:' || p_term_id::text || ':' || coalesce(p_unit_id::text, 'org') || ':' || p_key, 0));
  select * into s from app_private.visibility_settings
    where term_id = p_term_id and unit_id is not distinct from p_unit_id and setting_key = p_key for update;
  if coalesce(s.version, 0) is distinct from p_expected_version then
    raise exception using errcode = '40001', message = 'command_stale_version'; end if;
  old_value := coalesce(s.value, case when p_unit_id is null then app_private.visibility_team_value(p_term_id, p_key) else 'inherit' end);
  if s.id is null then
    insert into app_private.visibility_settings(term_id, unit_id, setting_key, value, updated_by)
      values (p_term_id, p_unit_id, p_key, p_value, actor.id) returning * into s;
  else
    update app_private.visibility_settings set value = p_value, version = version + 1, updated_at = statement_timestamp(), updated_by = actor.id
      where id = s.id returning * into s;
  end if;
  select display_name into who from public.members where id = actor.member_id;
  insert into app_private.visibility_setting_changes(term_id, unit_id, setting_key, old_value, new_value, actor_id, actor_name, request_id)
    values (p_term_id, p_unit_id, p_key, old_value, p_value, actor.id, coalesce(who, 'Someone'), p_request_id);
  return app_private.portal_command_finish(p_term_id, 'save_visibility_setting', p_request_id, payload,
    jsonb_build_object('unitId', s.unit_id, 'key', s.setting_key, 'value', s.value, 'version', s.version, 'updatedAt', s.updated_at));
end;
$$;

-- ---------- grants ----------

revoke all on function app_private.visibility_catalog(), app_private.visibility_value(uuid, uuid, text),
  app_private.visibility_openness(text), app_private.visibility_team_value(uuid, text),
  app_private.visibility_source(uuid, uuid, text), app_private.visibility_in_unit(uuid, uuid), app_private.visibility_head(uuid, uuid),
  app_private.visibility_unit(uuid, uuid),
  app_private.calendar_field_shown(public.work_items, public.calendar_events, text),
  app_private.calendar_location_for(public.work_items, public.calendar_events),
  app_private.calendar_redact(uuid, jsonb), app_private.calendar_outside_rows(uuid),
  app_private.calendar_rows(uuid), app_private.calendar_rows_before_visibility(uuid),
  public.read_people_directory(uuid), public.read_visibility_settings(uuid),
  public.save_visibility_setting(uuid, uuid, text, text, integer, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.read_people_directory(uuid), public.read_visibility_settings(uuid),
  public.save_visibility_setting(uuid, uuid, text, text, integer, uuid) to authenticated;

-- ---------- privacy registry ----------

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
values
  ('app_private.visibility_settings', 'operational', 'term', array['id'],
   'select app_private.disposition_key(''app_private.visibility_settings'',array[x.id::text]) target_hash,
     ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',x.id,null::uuid) held,
     encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.visibility_settings x where x.term_id=$1',
   app_private.disposition_structure('app_private.visibility_settings'), true),
  ('app_private.visibility_setting_changes', 'security', 'term', array['id'],
   'select app_private.disposition_key(''app_private.visibility_setting_changes'',array[x.id::text]) target_hash,
     ''security'' category,null::uuid root_id,app_private.retention_is_held($1,''security'',x.id,null::uuid) held,
     encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.visibility_setting_changes x where x.term_id=$1',
   app_private.disposition_structure('app_private.visibility_setting_changes'), false);

do $$
begin
  if not app_private.disposition_catalog_current() then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed',
      detail = 'A public or app_private table is still missing from app_private.disposition_sources.';
  end if;
end $$;

commit;

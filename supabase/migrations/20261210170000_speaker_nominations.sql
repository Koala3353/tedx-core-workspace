-- Open speaker nominations (feature request f5258ca7). Replaces the old Apps Script backend of the
-- nominations site: the page now lives at /nominate, needs no Google sign-in, and stores here.
--  * anon: read the form (read_nomination_form) and send a nomination (submit_nomination).
--  * read and open/close: full admins and the TALREC and PROGACT heads (same rule as Project progress).
-- Nominator details are optional. Limits: a per-device cap (the device id is a random id the page keeps
-- in the browser, so it only stops accidents and casual spam), a short per-device cooldown, a global
-- rate cap, and a hidden spam-trap field. A repeat of the same client key returns the first receipt.

create table app_private.nomination_forms (
  term_id uuid primary key references public.terms(id),
  is_open boolean not null default true,
  deadline_text text,
  closes_at timestamptz,
  intro text not null,
  closed_message text not null,
  confirmation_message text not null,
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  device_limit integer not null default 10 check (device_limit between 1 and 100),
  version integer not null default 1,
  updated_at timestamptz not null default statement_timestamp(),
  updated_by uuid references public.term_memberships(id)
);

create table app_private.speaker_nominations (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  client_key uuid not null unique,
  reference text not null,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  nominee_name text not null check (length(nominee_name) between 1 and 300),
  nominator_name text check (length(nominator_name) <= 200),
  nominator_email text check (length(nominator_email) <= 320),
  device_id text not null check (device_id ~ '^[0-9a-f-]{36}$'),
  form_version integer not null,
  created_at timestamptz not null default statement_timestamp()
);
create index speaker_nominations_term on app_private.speaker_nominations(term_id, created_at desc);
create index speaker_nominations_device on app_private.speaker_nominations(term_id, device_id, created_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['nomination_forms', 'speaker_nominations'] loop
    execute format('alter table app_private.%I enable row level security', relation);
    execute format('alter table app_private.%I force row level security', relation);
    execute format('revoke all on app_private.%I from public, anon, authenticated, service_role', relation);
    execute format('create trigger turnover_freeze_guard before insert or update or delete on app_private.%I
      for each row execute function app_private.turnover_frozen_guard()', relation);
  end loop;
end $$;

-- The questions as they were on the old site, with the old questions 4 and 6 merged into one (per Keene).
insert into app_private.nomination_forms(term_id, deadline_text, closes_at, intro, closed_message, confirmation_message, questions)
select t.id, 'January 15, 2027 at 11:59 PM', '2027-01-15 23:59:59+08',
  'Know someone whose work deserves a stage? Nominate them as a speaker for our upcoming TEDx event. You may submit more than one nomination.',
  'Speaker nominations are now closed. Thank you to everyone who sent in a name.',
  'Thank you for your nomination. Our speaker committee will review every submission and reach out to nominees directly.',
  '[
    {"key":"nomineeName","label":"Full Name of Nominee","description":"Please write the name the nominee would like to be credited with.","type":"text","required":true,"wordLimit":0,"options":[],"placeholder":"e.g. Maria Clara Santos"},
    {"key":"sexGender","label":"Sex/Gender (Optional)","description":"Optional. This helps us keep the speaker lineup balanced.","type":"dropdown","required":false,"wordLimit":0,"options":["Female","Male","Non-binary","Prefer to self-describe","Prefer not to say"],"placeholder":""},
    {"key":"age","label":"Age (Optional)","description":"Optional. An estimate is fine.","type":"number","required":false,"wordLimit":0,"options":[],"placeholder":"e.g. 34"},
    {"key":"nominationReason","label":"Why did you choose to nominate this person, and how do they embody the theme of Presence?","description":"Tell us what led you to this person and why their story should be heard on the TEDx stage.","type":"long text","required":true,"wordLimit":500,"options":[],"placeholder":""},
    {"key":"occupation","label":"Occupation and/or field of expertise of nominee","description":"Their current role, practice, or area of work.","type":"text","required":true,"wordLimit":0,"options":[],"placeholder":"e.g. Marine biologist, community organizer"},
    {"key":"contactDetails","label":"Contact Details of Nominee","description":"At least one way for us to reach them: email, phone number, or social media handle.","type":"long text","required":true,"wordLimit":0,"options":[],"placeholder":"Email, mobile number, or social media link"}
  ]'::jsonb
from public.terms t where t.state = 'active';

create function app_private.nomination_reader(p_term uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.full_admin(p_term) or exists(select 1 from public.org_units u
    where u.term_id = p_term and u.archived_at is null and u.code in ('TALREC', 'PROGACT')
      and coalesce(public.has_capability(p_term, 'committee.manage', u.id), false))
$$;

create function app_private.nomination_form_json(f app_private.nomination_forms) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('version', f.version, 'open', f.is_open and (f.closes_at is null or statement_timestamp() < f.closes_at),
    'manuallyOpen', f.is_open, 'closesAt', f.closes_at, 'deadlineText', f.deadline_text, 'intro', f.intro,
    'closedMessage', f.closed_message, 'confirmationMessage', f.confirmation_message, 'questions', f.questions, 'deviceLimit', f.device_limit)
$$;

-- Public: the form for the active term.
create function public.read_nomination_form() returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.nomination_form_json(f) from app_private.nomination_forms f
    join public.terms t on t.id = f.term_id where t.state = 'active' limit 1
$$;

-- Public: send one nomination. Returns {ok, reference} or {ok:false, reason}.
create function public.submit_nomination(p_answers jsonb, p_nominator jsonb, p_device text, p_client_key uuid, p_trap text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare f app_private.nomination_forms; q jsonb; v text; prior app_private.speaker_nominations; clean jsonb := '{}'::jsonb;
  n_name text; n_email text; ref text; new_id uuid;
begin
  select f2.* into f from app_private.nomination_forms f2 join public.terms t on t.id = f2.term_id where t.state = 'active' limit 1;
  if f.term_id is null then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  select * into prior from app_private.speaker_nominations where client_key = p_client_key;
  if prior.id is not null then return jsonb_build_object('ok', true, 'reference', prior.reference); end if;
  if not f.is_open or (f.closes_at is not null and statement_timestamp() >= f.closes_at) then
    return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if p_client_key is null or p_device is null or p_device !~ '^[0-9a-f-]{36}$' or jsonb_typeof(p_answers) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  -- Spam trap: people never see this field, so anything in it is a bot. Pretend it worked.
  if coalesce(btrim(p_trap), '') <> '' then return jsonb_build_object('ok', true, 'reference', 'NOM-' || upper(substr(md5(p_client_key::text), 1, 6))); end if;
  if (select count(*) from app_private.speaker_nominations where term_id = f.term_id and created_at > statement_timestamp() - interval '10 minutes') >= 120 then
    return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  if exists(select 1 from app_private.speaker_nominations where term_id = f.term_id and device_id = p_device and created_at > statement_timestamp() - interval '20 seconds') then
    return jsonb_build_object('ok', false, 'reason', 'slow'); end if;
  if (select count(*) from app_private.speaker_nominations where term_id = f.term_id and device_id = p_device) >= f.device_limit then
    return jsonb_build_object('ok', false, 'reason', 'limit', 'limit', f.device_limit); end if;
  for q in select value from jsonb_array_elements(f.questions) loop
    v := btrim(coalesce(p_answers ->> (q ->> 'key'), ''));
    if v = '' then
      if (q ->> 'required')::boolean then return jsonb_build_object('ok', false, 'reason', 'missing', 'key', q ->> 'key'); end if;
      continue;
    end if;
    if length(v) > 6000 or ((q ->> 'wordLimit')::int > 0 and array_length(regexp_split_to_array(v, '\s+'), 1) > (q ->> 'wordLimit')::int)
      or (q ->> 'type' = 'dropdown' and not (q -> 'options') ? v)
      or (q ->> 'type' = 'number' and v !~ '^\d{1,3}$') then
      return jsonb_build_object('ok', false, 'reason', 'invalid', 'key', q ->> 'key'); end if;
    clean := clean || jsonb_build_object(q ->> 'key', v);
  end loop;
  n_name := nullif(btrim(coalesce(p_nominator ->> 'name', '')), '');
  n_email := nullif(lower(btrim(coalesce(p_nominator ->> 'email', ''))), '');
  if length(n_name) > 200 or (n_email is not null and (length(n_email) > 320 or n_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')) then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'key', 'nominator'); end if;
  new_id := gen_random_uuid();
  ref := 'NOM-' || upper(substr(replace(new_id::text, '-', ''), 1, 6));
  insert into app_private.speaker_nominations(id, term_id, client_key, reference, answers, nominee_name, nominator_name, nominator_email, device_id, form_version)
    values (new_id, f.term_id, p_client_key, ref, clean, left(coalesce(clean ->> 'nomineeName', 'Unnamed'), 300), n_name, n_email, p_device, f.version);
  return jsonb_build_object('ok', true, 'reference', ref);
end;
$$;

-- Portal: list for readers, newest first.
create function public.read_nominations(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f app_private.nomination_forms;
begin
  if not app_private.nomination_reader(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  select * into f from app_private.nomination_forms where term_id = p_term_id;
  return jsonb_build_object('form', case when f.term_id is null then null else app_private.nomination_form_json(f) end,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'reference', n.reference, 'createdAt', n.created_at, 'nominee', n.nominee_name,
      'answers', n.answers, 'nominatorName', n.nominator_name, 'nominatorEmail', n.nominator_email) order by n.created_at desc)
      from app_private.speaker_nominations n where n.term_id = p_term_id), '[]'::jsonb));
end;
$$;

-- Portal: open or close the form by hand (the deadline still closes it).
create function public.set_nominations_open(p_term_id uuid, p_open boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f app_private.nomination_forms;
begin
  if not app_private.nomination_reader(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  update app_private.nomination_forms set is_open = p_open, version = version + 1, updated_at = statement_timestamp(),
    updated_by = public.current_term_membership(p_term_id) where term_id = p_term_id returning * into f;
  if f.term_id is null then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  return app_private.nomination_form_json(f);
end;
$$;

revoke all on function app_private.nomination_reader(uuid), app_private.nomination_form_json(app_private.nomination_forms),
  public.read_nomination_form(), public.submit_nomination(jsonb, jsonb, text, uuid, text),
  public.read_nominations(uuid), public.set_nominations_open(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.read_nomination_form(), public.submit_nomination(jsonb, jsonb, text, uuid, text) to anon, authenticated;
grant execute on function public.read_nominations(uuid), public.set_nominations_open(uuid, boolean) to authenticated;

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
select 'app_private.' || v.t, 'operational', 'term', v.k,
  format('select app_private.disposition_key(''app_private.%s'',array[%s]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',%s,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.%s x where x.term_id=$1', v.t, v.e, v.h, v.t),
  app_private.disposition_structure('app_private.' || v.t), false
from (values
  ('nomination_forms', array['term_id'], 'x.term_id::text', 'null::uuid'),
  ('speaker_nominations', array['id'], 'x.id::text', 'x.id')) v(t, k, e, h);

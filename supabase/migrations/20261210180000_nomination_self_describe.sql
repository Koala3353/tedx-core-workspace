-- Speaker nominations: keep the self-description typed after choosing "Prefer to self-describe"
-- (the old Apps Script stored it as <key>Other). Same function as 20261210170000 otherwise.

-- Public: send one nomination. Returns {ok, reference} or {ok:false, reason}.
create or replace function public.submit_nomination(p_answers jsonb, p_nominator jsonb, p_device text, p_client_key uuid, p_trap text default '')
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
    -- "Prefer to self-describe" carries the person's own words in <key>Other.
    if q ->> 'type' = 'dropdown' and v = 'Prefer to self-describe' then
      v := btrim(coalesce(p_answers ->> ((q ->> 'key') || 'Other'), ''));
      if length(v) > 60 then return jsonb_build_object('ok', false, 'reason', 'invalid', 'key', q ->> 'key'); end if;
      if v <> '' then clean := clean || jsonb_build_object((q ->> 'key') || 'Other', v); end if;
    end if;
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

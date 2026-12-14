-- Speed: remember permission checks for the rest of the request.
-- A Work list read for a PM called has_capability 1,092 times, current_term_membership 1,658 times and
-- has_work_capability 290 times, almost all with the same arguments: about 1 s of a 1.2 s call.
-- Same pattern as 20261208230000_access_check_cache: the answer is kept in a transaction-local setting
-- keyed by the signed-in user and the arguments, stamped with the access epoch, so any write to a table
-- these checks read (roles, assignments, memberships, units, terms...) in the same call invalidates it.
-- Each function keeps its OID (create or replace), so policies and views that call it get the cache too;
-- the original bodies move, unchanged, to *_compute functions only the wrappers call.
begin;

do $$
declare f record; def text;
begin
  for f in select * from (values
      ('public.has_capability(uuid,text,uuid)', 'has_capability', 'has_capability_compute'),
      ('public.current_term_membership(uuid)', 'current_term_membership', 'current_term_membership_compute'),
      ('public.has_work_capability(uuid,text)', 'has_work_capability', 'has_work_capability_compute')) v(sig, old, new)
  loop
    def := pg_get_functiondef(f.sig::regprocedure);
    def := replace(def, 'FUNCTION public.' || f.old || '(', 'FUNCTION app_private.' || f.new || '(');
    execute def;
  end loop;
end $$;

revoke all on function app_private.has_capability_compute(uuid, text, uuid) from public, anon, authenticated;
revoke all on function app_private.current_term_membership_compute(uuid) from public, anon, authenticated;
revoke all on function app_private.has_work_capability_compute(uuid, text) from public, anon, authenticated;

create or replace function public.current_term_membership(p_term_id uuid)
returns uuid language plpgsql stable security definer cost 500 set search_path = '' as $$
declare k text; v text; e text; r uuid;
begin
  k := 'app_ctm.k' || md5(coalesce(auth.uid()::text, '-') || '|' || coalesce(p_term_id::text, '-'));
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return nullif(split_part(v, '#', 2), '')::uuid;
  end if;
  r := app_private.current_term_membership_compute(p_term_id);
  perform set_config(k, e || '#' || coalesce(r::text, ''), true);
  return r;
end $$;

create or replace function public.has_capability(p_term_id uuid, p_capability text, p_unit_id uuid default null)
returns boolean language plpgsql stable security definer cost 1000 set search_path = '' as $$
declare k text; v text; e text; r boolean;
begin
  k := 'app_cap.k' || md5(coalesce(auth.uid()::text, '-') || '|' || coalesce(p_term_id::text, '-') || '|'
    || coalesce(p_capability, '-') || '|' || coalesce(p_unit_id::text, '-'));
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return split_part(v, '#', 2) = 't';
  end if;
  r := coalesce(app_private.has_capability_compute(p_term_id, p_capability, p_unit_id), false);
  perform set_config(k, e || '#' || case when r then 't' else 'f' end, true);
  return r;
end $$;

create or replace function public.has_work_capability(p_work_item_id uuid, p_capability text)
returns boolean language plpgsql stable security definer cost 100 set search_path = '' as $$
declare k text; v text; e text; r boolean;
begin
  k := 'app_wcap.k' || md5(coalesce(auth.uid()::text, '-') || '|' || coalesce(p_work_item_id::text, '-') || '|'
    || coalesce(p_capability, '-'));
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return case split_part(v, '#', 2) when 't' then true when 'f' then false end;
  end if;
  r := app_private.has_work_capability_compute(p_work_item_id, p_capability);
  perform set_config(k, e || '#' || case when r then 't' when not r then 'f' else 'n' end, true);
  return r;
end $$;

-- Speed: two SQL helpers were re-planned on every call (Postgres 17 does not cache plans for
-- SQL-language functions with SET options): about 20 ms per readiness check and 2 ms per review-heads
-- lookup. Same queries, in PL/pgSQL, so the plan is reused.
do $$
declare src text;
begin
  select prosrc into src from pg_proc where oid = 'app_private.readiness_authority_before_default(uuid,integer,uuid,uuid)'::regprocedure;
  src := regexp_replace(src, '[;[:space:]]+$', '');
  execute format($f$create or replace function app_private.readiness_authority_before_default(authority uuid, expected integer, term uuid, unit uuid)
    returns uuid language plpgsql stable security definer set search_path = '' as %L$f$, E'begin\nreturn (' || src || E');\nend');

  select prosrc into src from pg_proc where oid = 'app_private.task_review_heads(uuid)'::regprocedure;
  src := regexp_replace(src, '[;[:space:]]+$', '');
  execute format($f$create or replace function app_private.task_review_heads(p_work_item_id uuid)
    returns table(member_id uuid, display_name text) language plpgsql stable security definer set search_path = '' as %L$f$,
    E'#variable_conflict use_column\nbegin\nreturn query ' || src || E';\nend');
end $$;

-- Speed: the identity checks read auth.users and auth.identities and ran 600 to 800 times for one
-- people-directory read. Remember them for the rest of the statement (the epoch includes the statement
-- start time, so nothing carries over to the next request).
do $$
declare f record; def text;
begin
  for f in select * from (values
      ('app_private.is_school_identity(uuid)', 'is_school_identity'),
      ('app_private.verified_google_email(uuid)', 'verified_google_email')) v(sig, old)
  loop
    def := pg_get_functiondef(f.sig::regprocedure);
    def := replace(def, 'FUNCTION app_private.' || f.old || '(', 'FUNCTION app_private.' || f.old || '_compute(');
    execute def;
    execute format('revoke all on function app_private.%I_compute(uuid) from public, anon, authenticated', f.old);
  end loop;
end $$;

create or replace function app_private.is_school_identity(p_user_id uuid)
returns boolean language plpgsql stable set search_path = '' as $$
declare k text; v text; e text; r boolean;
begin
  if p_user_id is null then return app_private.is_school_identity_compute(p_user_id); end if;
  k := 'app_sid.k' || replace(p_user_id::text, '-', '');
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return split_part(v, '#', 2) = 't';
  end if;
  r := coalesce(app_private.is_school_identity_compute(p_user_id), false);
  perform set_config(k, e || '#' || case when r then 't' else 'f' end, true);
  return r;
end $$;

create or replace function app_private.verified_google_email(p_user uuid)
returns text language plpgsql stable set search_path = '' as $$
declare k text; v text; e text; r text;
begin
  if p_user is null then return app_private.verified_google_email_compute(p_user); end if;
  k := 'app_vge.k' || replace(p_user::text, '-', '');
  e := app_private.access_epoch();
  v := current_setting(k, true);
  if v is not null and v <> '' and split_part(v, '#', 1) = e then
    return case when split_part(v, '#', 2) = 'n' then null else substr(v, length(e) + 3) end;
  end if;
  r := app_private.verified_google_email_compute(p_user);
  perform set_config(k, e || '#' || case when r is null then 'n' else 'v' || r end, true);
  return r;
end $$;

commit;

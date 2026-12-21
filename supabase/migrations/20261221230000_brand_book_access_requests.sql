-- Public brand book (/brand-book/): someone without access to the Claude design system asks for it.
-- The request is stored and the developer is notified through the normal notification path,
-- so it reaches them in the app and by email or Telegram according to their own settings.
begin;

create table if not exists app_private.brand_book_access_requests (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id) on delete cascade,
  email text not null check (length(email) between 6 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  note text check (note is null or length(note) <= 500),
  device_id text check (device_id is null or length(device_id) <= 80),
  created_at timestamptz not null default statement_timestamp()
);
create index if not exists brand_book_access_requests_term_created on app_private.brand_book_access_requests (term_id, created_at desc);
alter table app_private.brand_book_access_requests enable row level security;
revoke all on app_private.brand_book_access_requests from public, anon, authenticated;

create or replace function public.request_brand_book_access(p_email text, p_name text, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.terms;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
  recipient uuid;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    return jsonb_build_object('ok', false, 'reason', 'email');
  end if;
  if length(v_name) < 1 or length(v_name) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'name');
  end if;
  if v_note is not null and length(v_note) > 500 then
    return jsonb_build_object('ok', false, 'reason', 'note');
  end if;
  select t2.* into t from public.terms t2 where t2.state = 'active' limit 1;
  if t.id is null then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;

  -- Abuse limits: the whole form, then one browser.
  if (select count(*) from app_private.brand_book_access_requests where created_at > statement_timestamp() - interval '10 minutes') >= 30 then
    return jsonb_build_object('ok', false, 'reason', 'busy');
  end if;
  if p_device is not null and (select count(*) from app_private.brand_book_access_requests
      where device_id = left(p_device, 80) and created_at > statement_timestamp() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'reason', 'limit');
  end if;
  -- Asking twice in a day is fine, but it only notifies once.
  if exists (select 1 from app_private.brand_book_access_requests
      where term_id = t.id and email = v_email and created_at > statement_timestamp() - interval '1 day') then
    return jsonb_build_object('ok', true, 'repeat', true);
  end if;

  insert into app_private.brand_book_access_requests (term_id, email, name, note, device_id)
  values (t.id, v_email, v_name, v_note, left(p_device, 80)) returning id into v_id;

  begin
    for recipient in select x from app_private.developer_recipients(t.organization_id, t.id) x loop
      perform app_private.notify(recipient, 'developer.message', v_id,
        'Brand book access request',
        left(v_name || ' (' || v_email || ') wants the Claude design system' || coalesce(': ' || v_note, '') || '. Add this email on the design system''s share settings.', 400),
        '/developer', 'brandbook:' || v_id, true);
    end loop;
  exception when others then
    raise warning using message = 'brand_book_notify_failed', detail = sqlstate;
  end;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.request_brand_book_access(text, text, text, text) from public;
grant execute on function public.request_brand_book_access(text, text, text, text) to anon, authenticated;

-- Privacy and retention registry: operational, kept with the term like nominations.
insert into app_private.disposition_sources (source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
values ('app_private.brand_book_access_requests', 'operational', 'term', array['id'],
$q$select app_private.disposition_key('app_private.brand_book_access_requests',array[x.id::text]) target_hash,
    'operational' category,null::uuid root_id,app_private.retention_is_held($1,'operational',x.id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,'UTF8')),'hex') state_hash from app_private.brand_book_access_requests x where x.term_id=$1$q$,
  app_private.disposition_structure('app_private.brand_book_access_requests'), false)
on conflict (source_key) do nothing;

commit;

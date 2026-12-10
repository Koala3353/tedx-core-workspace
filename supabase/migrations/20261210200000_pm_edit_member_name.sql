-- PMs (full admins) can change any core member's display name (a nickname) from the People page, without
-- going through an Organization draft. Same rules as set_own_display_name: 1 to 120 characters, no control
-- characters, recorded in profile_commands (actor_id is the PM), idempotent per request id. Historical
-- snapshots (task owner names, audit actor names) keep the name used at the time.
begin;

create function public.set_member_display_name(p_term_id uuid, p_member_id uuid, p_display_name text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare person public.members; actor text; previous public.profile_commands;
  clean text := btrim(coalesce(p_display_name, '')); fingerprint text; new_version integer;
begin
  if not app_private.full_admin(p_term_id)
    or not exists(select 1 from public.terms where id = p_term_id and state = 'active') then
    raise exception using errcode = '42501', message = 'profile_permission_denied';
  end if;
  if p_request_id is null or p_member_id is null or p_display_name is null then
    raise exception using errcode = '22023', message = 'profile_invalid_input';
  end if;
  if char_length(clean) not between 1 and 120 or clean ~ '[\u0001-\u001f\u007f-\u009f  ]' then
    raise exception using errcode = '22023', message = 'profile_invalid_name';
  end if;
  select m.* into person from public.members m
    where m.id = p_member_id and m.account_state = 'active'
      and exists(select 1 from public.term_memberships tm where tm.member_id = m.id and tm.term_id = p_term_id and tm.membership_kind = 'core')
    for update;
  if not found then raise exception using errcode = '42501', message = 'profile_permission_denied'; end if;
  fingerprint := encode(sha256(convert_to(jsonb_build_array(p_term_id, 'display_name', p_member_id, clean)::text, 'UTF8')), 'hex');
  select * into previous from public.profile_commands where member_id = person.id and request_id = p_request_id;
  if found then
    if previous.fingerprint <> fingerprint then raise exception using errcode = '22023', message = 'profile_request_conflict'; end if;
    return jsonb_build_object('displayName', person.display_name);
  end if;
  if person.display_name = clean then return jsonb_build_object('displayName', clean); end if;
  select m.display_name into actor from public.members m where m.auth_user_id = auth.uid() and m.organization_id = person.organization_id limit 1;
  update public.members set display_name = clean where id = person.id returning version into new_version;
  insert into public.profile_commands(member_id, request_id, actor_id, command, fingerprint, result_version, actor_display_name)
    values(person.id, p_request_id, auth.uid(), 'display_name', fingerprint, new_version, coalesce(actor, 'A project manager'));
  return jsonb_build_object('displayName', clean);
end;
$$;
revoke all on function public.set_member_display_name(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.set_member_display_name(uuid, uuid, text, uuid) to authenticated;

commit;

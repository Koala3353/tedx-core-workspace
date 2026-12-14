-- Hide or delete speaker nominations (request 7c70f349): readers can hide spam, duplicates or unserious
-- nominations (reversible, kept out of the list and the CSV), and delete a hidden one for good.

alter table app_private.speaker_nominations
  add column hidden_at timestamptz,
  add column hidden_by uuid references public.term_memberships(id),
  add column hidden_reason text check (hidden_reason in ('spam', 'duplicate', 'not_serious', 'other')),
  add constraint speaker_nominations_hidden_shape check ((hidden_at is null) = (hidden_reason is null));

update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
where source_key = 'app_private.speaker_nominations';

create or replace function public.read_nominations(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f app_private.nomination_forms;
begin
  if not app_private.nomination_reader(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  select * into f from app_private.nomination_forms where term_id = p_term_id;
  return jsonb_build_object('form', case when f.term_id is null then null else app_private.nomination_form_json(f) end,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'reference', n.reference, 'createdAt', n.created_at, 'nominee', n.nominee_name,
      'answers', n.answers, 'nominatorName', n.nominator_name, 'nominatorEmail', n.nominator_email,
      'hiddenAt', n.hidden_at, 'hiddenReason', n.hidden_reason,
      'hiddenBy', (select m.display_name from public.term_memberships tm join public.members m on m.id = tm.member_id where tm.id = n.hidden_by))
      order by n.created_at desc)
      from app_private.speaker_nominations n where n.term_id = p_term_id), '[]'::jsonb));
end;
$$;

create function public.set_nomination_hidden(p_term_id uuid, p_id uuid, p_hidden boolean, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n app_private.speaker_nominations;
begin
  if not app_private.nomination_reader(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_id is null or p_hidden is null or (p_hidden and coalesce(p_reason, '') not in ('spam', 'duplicate', 'not_serious', 'other')) then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  update app_private.speaker_nominations set
    hidden_at = case when p_hidden then statement_timestamp() end,
    hidden_by = case when p_hidden then public.current_term_membership(p_term_id) end,
    hidden_reason = case when p_hidden then p_reason end
  where id = p_id and term_id = p_term_id returning * into n;
  if n.id is null then raise exception using errcode = 'P0002', message = 'command_not_found'; end if;
  return jsonb_build_object('id', n.id, 'hiddenAt', n.hidden_at, 'hiddenReason', n.hidden_reason);
end;
$$;

-- Only a hidden nomination can be deleted, so nothing disappears in one click.
create function public.delete_nomination(p_term_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gone uuid;
begin
  if not app_private.nomination_reader(p_term_id) then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  delete from app_private.speaker_nominations where id = p_id and term_id = p_term_id and hidden_at is not null returning id into gone;
  if gone is null then raise exception using errcode = 'P0002', message = 'command_not_found'; end if;
  return jsonb_build_object('id', gone);
end;
$$;

revoke all on function public.set_nomination_hidden(uuid, uuid, boolean, text), public.delete_nomination(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_nomination_hidden(uuid, uuid, boolean, text), public.delete_nomination(uuid, uuid) to authenticated;

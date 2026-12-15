-- Speaker assignments (request 97266f48, 2026-12-15): more than one member per speaker.
-- The first assignee stays contact_membership_id (the speaker's main contact on My part); up to four more
-- go in extra_contact_ids. save_speaker takes contactMembershipIds (ordered); contactMembershipId still works
-- and keeps the extras. read_speaker_tracker adds `assignees` (all of them, main contact first).
begin;
alter table app_private.speakers add column extra_contact_ids uuid[] not null default '{}'
  check (cardinality(extra_contact_ids) <= 4);
update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
  where source_key = 'app_private.speakers';

CREATE OR REPLACE FUNCTION public.save_speaker(p_term_id uuid, p_speaker_id uuid, p_values jsonb, p_expected_version integer, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor public.term_memberships; s app_private.speakers; term public.terms; prior jsonb; payload jsonb;
  mail text; name text; title text; contact uuid; archive boolean; v_phone text; extra uuid[] := '{}'; ids uuid[];
begin
  actor:=app_private.speaker_actor(p_term_id,true);
  payload:=jsonb_build_array(p_speaker_id,p_values,p_expected_version);
  prior:=app_private.portal_command_prior(p_term_id,'save_speaker',p_request_id,payload);
  if prior is not null then return prior; end if;
  if p_values is null or jsonb_typeof(p_values)<>'object'
    or exists(select 1 from jsonb_object_keys(p_values) k where k not in ('email','name','talkTitle','contactMembershipId','contactMembershipIds','archived','phone')) then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  mail:=nullif(lower(btrim(coalesce(p_values->>'email',''))),''); name:=btrim(p_values->>'name'); title:=nullif(btrim(coalesce(p_values->>'talkTitle','')),'');
  archive:=coalesce((p_values->>'archived')::boolean,false);
  v_phone:=nullif(btrim(coalesce(p_values->>'phone','')),'');
  -- contactMembershipIds (request 97266f48): everyone assigned, first one is the speaker's main contact.
  if p_values ? 'contactMembershipIds' then
    if jsonb_typeof(p_values->'contactMembershipIds')<>'array' or jsonb_array_length(p_values->'contactMembershipIds')>5
      or exists(select 1 from jsonb_array_elements(p_values->'contactMembershipIds') x where jsonb_typeof(x)<>'string'
        or x#>>'{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      raise exception using errcode='22023',message='command_validation_failed'; end if;
    select coalesce(array_agg(x::uuid order by o),'{}') into ids from (select distinct on (x) x, o from jsonb_array_elements_text(p_values->'contactMembershipIds') with ordinality t(x,o) order by x,o) d;
    if exists(select 1 from unnest(ids) u where not exists(select 1 from public.term_memberships where id=u and term_id=p_term_id and membership_kind='core')) then
      raise exception using errcode='22023',message='command_validation_failed'; end if;
    contact:=ids[1]; extra:=coalesce(ids[2:5],'{}');
  elsif nullif(p_values->>'contactMembershipId','') is not null then
    contact:=(p_values->>'contactMembershipId')::uuid;
    if not exists(select 1 from public.term_memberships where id=contact and term_id=p_term_id and membership_kind='core') then
      raise exception using errcode='22023',message='command_validation_failed'; end if;
  end if;
  if (mail is not null and (length(mail)>254 or mail !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'))
    or (v_phone is not null and v_phone !~ '^[0-9+() .-]{7,30}$')
    or name is null or length(name) not between 1 and 200 or length(title)>240 then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  if p_speaker_id is null then
    if archive then raise exception using errcode='22023',message='command_validation_failed'; end if;
    if mail is not null and exists(select 1 from app_private.speakers where term_id=p_term_id and guest_email=mail and archived_at is null) then
      raise exception using errcode='23505',message='command_conflict'; end if;
    select * into term from public.terms where id=p_term_id;
    insert into app_private.speakers(term_id,guest_email,display_name,talk_title,contact_membership_id,extra_contact_ids,contact_phone,created_by,updated_by)
      values(p_term_id,mail,name,title,contact,extra,v_phone,actor.id,actor.id) returning * into s;
    insert into app_private.speaker_requirements(term_id,speaker_id,kind,label,due_on,sort_order)
    select p_term_id,s.id,v.kind,v.label,term.event_date-v.days_before,v.sort_order
    from (values ('bio','Short bio',75,10),('headshot','Headshot photo',75,20),('outline','Talk outline',60,30),
      ('script','Script draft',45,40),('slides','Slides',14,50),('rehearsal_rsvp','Rehearsal RSVP',7,60)) v(kind,label,days_before,sort_order);
  else
    select * into s from app_private.speakers where id=p_speaker_id and term_id=p_term_id and archived_at is null for update;
    if not found then raise exception using errcode='42501',message='command_permission_denied'; end if;
    if s.version is distinct from p_expected_version then raise exception using errcode='PT409',message='command_stale_version'; end if;
    if not archive and mail is not null and mail is distinct from s.guest_email and exists(select 1 from app_private.speakers
      where term_id=p_term_id and guest_email=mail and archived_at is null and id<>s.id) then
      raise exception using errcode='23505',message='command_conflict'; end if;
    update app_private.speakers set guest_email=mail,display_name=name,talk_title=title,contact_membership_id=contact,
      extra_contact_ids=case when p_values ? 'contactMembershipIds' then extra when contact is distinct from s.contact_membership_id then array_remove(s.extra_contact_ids,contact) else s.extra_contact_ids end,
      contact_phone=v_phone,
      archived_at=case when archive then statement_timestamp() end,version=version+1,updated_at=statement_timestamp(),updated_by=actor.id
      where id=s.id returning * into s;
  end if;
  return app_private.portal_command_finish(p_term_id,'save_speaker',p_request_id,payload,
    jsonb_build_object('id',s.id,'version',s.version,'archived',s.archived_at is not null));
end;
$function$;

CREATE OR REPLACE FUNCTION public.read_speaker_tracker(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; unit uuid;
begin
  perform app_private.speaker_actor(p_term_id,false);
  unit:=app_private.talrec_unit(p_term_id);
  result:=jsonb_build_object(
    'canManage',app_private.speaker_manager(p_term_id),
    'speakers',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'version',s.version,'email',s.guest_email,'name',s.display_name,
        'talkTitle',s.talk_title,'phone',s.contact_phone,'contact',app_private.speaker_contact(s.contact_membership_id),
        'assignees',coalesce((select jsonb_agg(c order by o) from (select app_private.speaker_contact(u) c, o from unnest(array[s.contact_membership_id]||s.extra_contact_ids) with ordinality t(u,o) where u is not null) a where c is not null),'[]'::jsonb),
        'invitation',(select jsonb_build_object('state',case when i.revoked_at is not null then 'revoked'
              when i.expires_at<=statement_timestamp() then 'expired' when i.redeemed_at is not null then 'accepted' else 'pending' end,
            'expiresAt',i.expires_at)
          from public.guest_invitations i where i.term_id=p_term_id and i.email=s.guest_email
          order by i.created_at desc,i.id limit 1),
        'requirements',app_private.speaker_requirements_json(s.id)) order by s.display_name,s.id)
      from app_private.speakers s where s.term_id=p_term_id and s.archived_at is null),'[]'::jsonb),
    'contacts',coalesce((select jsonb_agg(c.contact order by c.contact->>'name') from (
        select distinct on (d.term_membership_id) app_private.speaker_contact(d.term_membership_id) contact
        from public.unit_memberships d where unit is not null and d.unit_id=unit and d.status='active'
          and d.effective_from<=statement_timestamp() and d.effective_to>statement_timestamp()) c
      where c.contact is not null),'[]'::jsonb));
  perform app_private.record_content_read('read_speaker_tracker',p_term_id,null,jsonb_array_length(result->'speakers')>0);
  return result;
end;
$function$;

commit;

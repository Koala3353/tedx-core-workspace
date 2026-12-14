-- Talent Management requests (b58b7ae6, 3ffbe1d9), 2026-12-14.
-- 1. Final speaker lineup: a contact number per speaker, and email becomes optional (a speaker without one
--    simply can't be sent a guest-portal invite until it's added). The number is returned by the speaker
--    tracker, which only Talent Management members, Talent Management heads and admins can read.
-- 2. Heads can flag a committee task as important; members of that committee then see it on their
--    Talent Management dashboard alongside their own tasks.
-- 3. read_talent_dashboard: Talent Management's tasks (all of them for heads and admins; own and flagged
--    ones for members) and whether the viewer has reminders switched on.
begin;

alter table app_private.speakers alter column guest_email drop not null;
alter table app_private.speakers drop constraint speakers_guest_email_check;
alter table app_private.speakers add constraint speakers_guest_email_check check (guest_email is null or ((length(guest_email) <= 254)
  and (guest_email = lower(btrim(guest_email))) and (guest_email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'::text)));
alter table app_private.speakers add column contact_phone text
  check (contact_phone is null or contact_phone ~ '^[0-9+() .-]{7,30}$');
update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
  where source_key = 'app_private.speakers';

CREATE OR REPLACE FUNCTION public.save_speaker(p_term_id uuid, p_speaker_id uuid, p_values jsonb, p_expected_version integer, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor public.term_memberships; s app_private.speakers; term public.terms; prior jsonb; payload jsonb;
  mail text; name text; title text; contact uuid; archive boolean; v_phone text;
begin
  actor:=app_private.speaker_actor(p_term_id,true);
  payload:=jsonb_build_array(p_speaker_id,p_values,p_expected_version);
  prior:=app_private.portal_command_prior(p_term_id,'save_speaker',p_request_id,payload);
  if prior is not null then return prior; end if;
  if p_values is null or jsonb_typeof(p_values)<>'object'
    or exists(select 1 from jsonb_object_keys(p_values) k where k not in ('email','name','talkTitle','contactMembershipId','archived','phone')) then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  mail:=nullif(lower(btrim(coalesce(p_values->>'email',''))),''); name:=btrim(p_values->>'name'); title:=nullif(btrim(coalesce(p_values->>'talkTitle','')),'');
  archive:=coalesce((p_values->>'archived')::boolean,false);
  v_phone:=nullif(btrim(coalesce(p_values->>'phone','')),'');
  if nullif(p_values->>'contactMembershipId','') is not null then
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
    insert into app_private.speakers(term_id,guest_email,display_name,talk_title,contact_membership_id,contact_phone,created_by,updated_by)
      values(p_term_id,mail,name,title,contact,v_phone,actor.id,actor.id) returning * into s;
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
    update app_private.speakers set guest_email=mail,display_name=name,talk_title=title,contact_membership_id=contact,contact_phone=v_phone,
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

create table app_private.task_flags (
  work_item_id uuid primary key references public.work_items(id) on delete cascade,
  term_id uuid not null references public.terms(id),
  flagged_by uuid not null references public.term_memberships(id),
  flagged_at timestamptz not null default statement_timestamp()
);
create index task_flags_term on app_private.task_flags(term_id);
create index task_flags_flagged_by on app_private.task_flags(flagged_by);
alter table app_private.task_flags enable row level security;
revoke all on app_private.task_flags from public, anon, authenticated;

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
select 'app_private.task_flags', 'operational', 'term', array['work_item_id'],
  'select app_private.disposition_key(''app_private.task_flags'',array[x.work_item_id::text]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',x.work_item_id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.task_flags x where x.term_id=$1',
  app_private.disposition_structure('app_private.task_flags'), false;

create function public.set_task_flag(p_term_id uuid, p_work_item_id uuid, p_flagged boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; w public.work_items;
begin
  actor := app_private.request_actor(p_term_id, true);
  if p_flagged is null or app_private.disposition_replay_required(p_term_id) then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  select x.* into w from public.work_items x join public.tasks t on t.work_item_id = x.id
    where x.id = p_work_item_id and x.term_id = p_term_id and x.archived_at is null;
  if not found or not app_private.task_manager(w) then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  if p_flagged then
    insert into app_private.task_flags(work_item_id, term_id, flagged_by) values (w.id, p_term_id, actor.id)
      on conflict (work_item_id) do nothing;
  else
    delete from app_private.task_flags where work_item_id = w.id;
  end if;
  return jsonb_build_object('id', w.id, 'flagged', p_flagged);
end $$;

insert into public.restricted_read_endpoints(endpoint, argument_types) values ('read_talent_dashboard', 'uuid');

create function public.read_talent_dashboard(p_term_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid; member uuid; unit uuid; manager boolean; tasks jsonb;
begin
  perform app_private.speaker_actor(p_term_id, false);
  me := public.current_term_membership(p_term_id);
  select member_id into member from public.term_memberships where id = me;
  unit := app_private.talrec_unit(p_term_id);
  manager := app_private.speaker_manager(p_term_id);
  select jsonb_agg(public.read_task(x.id) - array['body','checklist','evidence','parentId']
      || jsonb_build_object('flagged', x.flagged, 'mine', x.mine)
      order by coalesce(x.due_at, (x.due_on + 1)::timestamp at time zone 'Asia/Manila') nulls last, x.id)
    into tasks
  from (
    select w.id, w.due_at, w.due_on, f.work_item_id is not null as flagged,
      (t.assignee_id = member or exists(select 1 from public.task_collaborators c where c.work_item_id = w.id and c.member_id = member)) as mine
    from public.work_items w join public.tasks t on t.work_item_id = w.id
    left join app_private.task_flags f on f.work_item_id = w.id
    where w.term_id = p_term_id and w.archived_at is null and unit is not null
      and (w.lead_unit_id = unit or t.assigned_unit_id = unit)
      and t.workflow_state <> 'cancelled'
      and (t.workflow_state <> 'done' or greatest(w.updated_at, t.updated_at) > statement_timestamp() - interval '14 days')
      and public.can_access_work(w.id, 'detail')
    limit 300
  ) x
  where manager or x.mine or x.flagged;
  perform app_private.record_content_read('read_talent_dashboard', p_term_id, null, tasks is not null);
  return jsonb_build_object('canManage', manager, 'memberId', member, 'unitId', unit,
    'remindersOn', coalesce(app_private.member_reminders_on(me), false), 'tasks', coalesce(tasks, '[]'::jsonb));
end $$;

revoke all on function public.set_task_flag(uuid, uuid, boolean), public.read_talent_dashboard(uuid) from public, anon, authenticated;
grant execute on function public.set_task_flag(uuid, uuid, boolean), public.read_talent_dashboard(uuid) to authenticated;

commit;

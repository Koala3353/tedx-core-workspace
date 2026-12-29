-- Announcements for committees. Until now each audience had a single announcement that every new one replaced,
-- only the first told anyone, and a head could post only after a PM allowed it. Now every post is its own
-- announcement, heads can post to the committee they lead, and posts can be edited or removed.
-- Nothing had been posted when this was written, so there is no data to move.

-- One presentation control per target still holds for everything except announcements.
alter table public.presentation_controls drop constraint presentation_controls_pkey;
alter table public.presentation_versions drop constraint presentation_versions_control_id_fkey;
alter table public.announcement_acknowledgments drop constraint announcement_acknowledgments_announcement_id_fkey;
alter table public.presentation_controls drop constraint presentation_controls_work_item_id_key;
alter table public.presentation_controls add primary key (work_item_id);
alter table public.presentation_versions add foreign key (control_id) references public.presentation_controls(work_item_id);
alter table public.announcement_acknowledgments add foreign key (announcement_id) references public.presentation_controls(work_item_id);
create unique index presentation_controls_one_per_target on public.presentation_controls (term_id, kind, target_kind, target_id) where kind <> 'bulletin';
create index presentation_controls_bulletins on public.presentation_controls (term_id, target_kind, target_id) where kind = 'bulletin';
update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
  where source_key in ('public.presentation_controls', 'public.presentation_versions', 'public.announcement_acknowledgments');

-- Who can post to an audience: PMs to anyone, heads to the committee they lead, and anyone a PM allowed.
create function app_private.can_post_announcement(p_term uuid, p_membership uuid, p_target_kind text, p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_membership is not null and case
    when p_target_kind = 'term' and p_target = p_term then
      app_private.full_admin(p_term) or app_private.bulletin_single_admin_allowed(p_term, p_membership, p_target_kind, p_target)
    when p_target_kind = 'unit' and exists (select 1 from public.org_units u where u.id = p_target and u.term_id = p_term and u.archived_at is null) then
      app_private.full_admin(p_term)
      or app_private.bulletin_single_admin_allowed(p_term, p_membership, p_target_kind, p_target)
      or (public.has_capability(p_term, 'committee.manage', p_target) and exists (select 1 from public.unit_memberships um
        where um.term_membership_id = p_membership and um.unit_id = p_target and um.status = 'active' and um.deployment_type = 'head'
          and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp()))
    else false end, false)
$$;

-- The core members an announcement reaches.
create function app_private.announcement_audience(p_term uuid, p_target_kind text, p_target uuid) returns table(membership_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select tm.id, m.auth_user_id from public.term_memberships tm join public.members m on m.id = tm.member_id
  where tm.term_id = p_term and tm.membership_kind = 'core' and tm.status = 'active' and tm.ends_at > statement_timestamp()
    and (p_target_kind = 'term' or exists (select 1 from public.unit_memberships um
      where um.term_membership_id = tm.id and um.unit_id = p_target and um.status = 'active'
        and um.effective_from <= statement_timestamp() and um.effective_to > statement_timestamp()))
$$;

-- The text of an announcement can have line breaks.
CREATE OR REPLACE FUNCTION app_private.validate_presentation_before_branding(p_kind text, d jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$begin
 if p_kind is distinct from 'bulletin'then perform app_private.validate_presentation_before_announcements(p_kind,d);return;end if;
 if not coalesce(app_private.definition_keys(d,array['version','title','body','requiredAck','pinned','expiresAt']),false)
  or(select count(*)from jsonb_object_keys(d))<>6 or d->'version'is distinct from '1'::jsonb
  or not app_private.presentation_text(d->'title',200)or jsonb_typeof(d->'body')is distinct from 'string'or not app_private.presentation_text(to_jsonb(replace(d->>'body',E'\n',' ')),10000)
  or jsonb_typeof(d->'requiredAck')is distinct from 'boolean'or jsonb_typeof(d->'pinned')is distinct from 'boolean'
  or jsonb_typeof(d->'expiresAt')is distinct from 'string'or(d->>'expiresAt')!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$'
 then raise exception using errcode='22023',message='command_validation_failed';end if;
 begin perform(d->>'expiresAt')::timestamptz;exception when others then raise exception using errcode='22023',message='command_validation_failed';end;
end$function$;

-- PMs and the people who can post to an audience see its announcements too, without being asked to confirm them.
-- An edited announcement keeps who posted it and when.
CREATE OR REPLACE FUNCTION app_private.visible_announcements(p_term_id uuid, p_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(announcement_id uuid, publication jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m uuid;invitation uuid;r record;d jsonb;in_audience boolean;expired boolean;material uuid;ack_at timestamptz;files jsonb;
begin
 invitation:=app_private.bulletin_reader(p_term_id);m:=public.current_term_membership(p_term_id);
 for r in select c.work_item_id,c.target_kind,c.target_id,u.name as unit_name,v.*,publisher.display_name as publisher_name,origin.published_at as posted_at
  from public.presentation_controls c join public.work_items w on w.id=c.work_item_id and w.term_id=c.term_id and w.archived_at is null
  left join public.org_units u on u.id=c.target_id and u.term_id=c.term_id
  cross join lateral(select pv.*from public.presentation_versions pv where pv.control_id=c.work_item_id order by pv.version desc limit 1)v
  cross join lateral(select pv.actor_id,pv.published_at from public.presentation_versions pv where pv.control_id=c.work_item_id order by pv.version limit 1)origin
  join public.members publisher on publisher.auth_user_id=origin.actor_id and publisher.organization_id=w.organization_id
  where c.term_id=p_term_id and c.kind='bulletin'and(p_id is null or c.work_item_id=p_id)
   and((invitation is null and((c.target_kind='term'and c.target_id=p_term_id)or(c.target_kind='unit'and u.archived_at is null and u.id is not null and exists(
     select 1 from public.unit_memberships um where um.term_membership_id=m and um.term_id=p_term_id and um.organization_id=w.organization_id and um.unit_id=c.target_id and um.status='active'and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp()))
      or app_private.can_post_announcement(p_term_id,m,c.target_kind,c.target_id)))
    or(invitation is not null and exists(select 1 from public.guest_invitations share where share.term_id=p_term_id and share.redeemed_by=auth.uid()
     and share.email=app_private.verified_google_email(auth.uid())and share.revoked_at is null and share.expires_at>statement_timestamp()
     and app_private.active_guest_sponsor(share.sponsor_id)and coalesce(v.definition->'guests','[]')?share.id::text)))
 loop
  d:=r.definition;begin perform app_private.validate_presentation('bulletin',d);exception when invalid_parameter_value then continue;end;
  in_audience:=invitation is not null or r.target_kind='term'or exists(select 1 from public.unit_memberships um where um.term_membership_id=m and um.unit_id=r.target_id and um.status='active'
   and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp());
  expired:=(d->>'expiresAt')::timestamptz<=statement_timestamp();material:=app_private.bulletin_material_revision(r.work_item_id,r.version,d);
  select acknowledged_at into ack_at from public.announcement_acknowledgments a where a.announcement_id=r.work_item_id and a.material_revision_id=material and a.actor_id=auth.uid();
  select coalesce(jsonb_agg(jsonb_build_object('assetId',a.id,'workId',a.origin_work_item_id,'name',a.filename)order by x.ord),'[]')into files
   from jsonb_array_elements_text(coalesce(d->'attachments','[]'))with ordinality x(id,ord)join public.assets a on a.id=x.id::uuid
   join public.work_items origin on origin.id=a.origin_work_item_id and origin.term_id=p_term_id and origin.archived_at is null
   where a.state='finalized'and a.kind='upload'and public.can_access_work(origin.id,'detail');
  announcement_id:=r.work_item_id;
  publication:=jsonb_build_object('id',r.work_item_id,'revisionId',r.id,'version',r.version,'materialRevisionId',material,'acknowledged',ack_at is not null,'acknowledgedAt',ack_at,
   'title',d->>'title','body',d->>'body','requiredAck',(d->>'requiredAck')::boolean and in_audience,'pinned',(d->>'pinned')::boolean and not expired,'expired',expired,'expiresAt',d->>'expiresAt',
   'publishedAt',r.posted_at,'editedAt',case when r.published_at>r.posted_at then r.published_at end,'publisherName',r.publisher_name,'attachments',files,
   'audience',jsonb_build_object('kind',case when invitation is not null then 'shared'when r.target_kind='term'then 'core'else'unit'end,
    'id',case when invitation is not null then null else r.target_id end,'name',case when invitation is not null then 'Shared with you'when r.target_kind='term'then 'Core team'else r.unit_name end));
  return next;
 end loop;
end$function$;

-- Reading one also says whether this person can change it, and how many people have confirmed it.
create or replace function app_private.p46_read_read_announcement(p_term_id uuid, p_announcement_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; c public.presentation_controls; d jsonb; author uuid;
begin
  perform app_private.bulletin_reader(p_term_id);
  if p_announcement_id is null then return null; end if;
  select publication into v from app_private.visible_announcements(p_term_id, p_announcement_id);
  if v is null then return null; end if;
  select * into c from public.presentation_controls where work_item_id = p_announcement_id;
  if not app_private.can_post_announcement(p_term_id, public.current_term_membership(p_term_id), c.target_kind, c.target_id) then return v; end if;
  select definition into d from public.presentation_versions where control_id = c.work_item_id order by version desc limit 1;
  select actor_id into author from public.presentation_versions where control_id = c.work_item_id order by version limit 1;
  return v || jsonb_build_object('edit', d) || case when (d->>'requiredAck')::boolean then jsonb_build_object('confirmed', (
    select jsonb_build_object('done', count(*) filter (where exists (select 1 from public.announcement_acknowledgments k
      where k.announcement_id = c.work_item_id and k.material_revision_id = (v->>'materialRevisionId')::uuid and k.actor_id = a.user_id)), 'of', count(*))
    from app_private.announcement_audience(p_term_id, c.target_kind, c.target_id) a where a.user_id is distinct from author)) else '{}'::jsonb end;
end $$;

-- The audiences this person can post to, their own committees first, with how many people each reaches.
CREATE OR REPLACE FUNCTION app_private.p46_read_read_announcement_publishing_options(p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.term_memberships;targets jsonb;begin
 m:=app_private.request_actor(p_term_id);
 select coalesce(jsonb_agg(jsonb_build_object('kind',x.kind,'id',x.id,'name',x.name,'people',(select count(*)from app_private.announcement_audience(p_term_id,x.kind,x.id)a where a.membership_id<>m.id))
   order by x.leads desc,x.kind,x.name,x.id),'[]')into targets from(
   select 'term'as kind,p_term_id as id,'Core team'as name,false as leads
   union all select 'unit',u.id,u.name,exists(select 1 from public.unit_memberships um where um.term_membership_id=m.id and um.unit_id=u.id and um.status='active'and um.deployment_type='head'
     and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp())
    from public.org_units u where u.term_id=p_term_id and u.archived_at is null)x
  where app_private.can_post_announcement(p_term_id,m.id,x.kind,x.id);
 if targets='[]'::jsonb then return jsonb_build_object('targets',targets,'attachments','[]'::jsonb,'guests','[]'::jsonb);end if;
 return jsonb_build_object('targets',targets,
 'attachments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.filename,'workTitle',w.title)order by a.id)from public.assets a join public.work_items w on w.id=a.origin_work_item_id
  where w.term_id=p_term_id and w.archived_at is null and a.state='finalized'and a.kind='upload'and public.can_access_work(w.id,'detail')),'[]'),
 'guests',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.email,'expiresAt',i.expires_at)order by i.id)from public.guest_invitations i where i.term_id=p_term_id and i.sponsor_id=m.id and i.revoked_at is null and i.expires_at>statement_timestamp()and i.redeemed_by is not null and i.email=app_private.verified_google_email(i.redeemed_by)and app_private.active_guest_sponsor(i.sponsor_id)),'[]'));
end$function$;

-- Files and guests must be ones the person posting can use. The ones already on the announcement may stay.
create function app_private.check_announcement(p_term uuid, p_definition jsonb, p_before jsonb default null) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_definition is null then raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform app_private.validate_presentation('bulletin', p_definition);
  if (p_definition->>'expiresAt')::timestamptz <= statement_timestamp() then
    raise exception using errcode = '22023', message = 'command_validation_failed'; end if;
  perform app_private.bulletin_references(p_term, jsonb_build_object(
    'attachments', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(p_definition->'attachments', '[]')) x
      where not coalesce(p_before->'attachments', '[]') @> jsonb_build_array(x)), '[]'),
    'guests', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(p_definition->'guests', '[]')) x
      where not coalesce(p_before->'guests', '[]') @> jsonb_build_array(x)), '[]')));
end $$;

-- Whoever wrote it has read it, so they are never asked or reminded to confirm.
create function app_private.confirm_own_announcement(p_term uuid, p_announcement uuid, p_version integer, p_version_id uuid, p_definition jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.announcement_acknowledgments(term_id, announcement_id, material_revision_id, actor_id, publication_id)
  select p_term, p_announcement, app_private.bulletin_material_revision(p_announcement, p_version, p_definition), auth.uid(), p_version_id
  where (p_definition->>'requiredAck')::boolean on conflict do nothing
$$;

create function public.post_announcement(p_term_id uuid, p_target_kind text, p_target_id uuid, p_definition jsonb, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.term_memberships; payload jsonb; r jsonb; s uuid; w public.work_items; v uuid;
begin
  perform app_private.readiness_lock(p_term_id);
  m := app_private.request_actor(p_term_id, true);
  if not app_private.can_post_announcement(p_term_id, m.id, p_target_kind, p_target_id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  payload := jsonb_build_array(p_term_id, p_target_kind, p_target_id, p_definition);
  r := app_private.begin_work_command('post_announcement', p_request_id, payload);
  if r is not null then return r; end if;
  perform app_private.check_announcement(p_term_id, p_definition);
  insert into public.status_definitions(organization_id, term_id, resource_kind, stable_key, semantic_category, label)
    values (m.organization_id, p_term_id, 'announcement', 'draft', 'draft', 'Draft') on conflict (term_id, resource_kind, stable_key) do nothing;
  select id into s from public.status_definitions where term_id = p_term_id and resource_kind = 'announcement' and stable_key = 'draft';
  insert into public.work_items(organization_id, term_id, kind, title, classification, owner_member_id, owner_display_name, status_id)
    values (m.organization_id, p_term_id, 'announcement', 'Announcement', 'restricted', m.member_id,
      (select display_name from public.members where id = m.member_id), s) returning * into w;
  insert into public.announcements(work_item_id, organization_id, term_id) values (w.id, w.organization_id, w.term_id);
  insert into public.presentation_controls(term_id, kind, target_kind, target_id, work_item_id) values (p_term_id, 'bulletin', p_target_kind, p_target_id, w.id);
  insert into public.presentation_versions(control_id, version, definition, previous_version, actor_id, reason)
    values (w.id, w.version, p_definition, 0, auth.uid(), 'Posted') returning id into v;
  perform app_private.confirm_own_announcement(p_term_id, w.id, w.version, v, p_definition);
  return app_private.finish_work_command(w, 'post_announcement', p_request_id, payload,
    jsonb_build_object('id', w.id, 'version', w.version), '["presentation_version"]');
end $$;

create function public.edit_announcement(p_term_id uuid, p_announcement_id uuid, p_definition jsonb, p_expected_version integer, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.term_memberships; payload jsonb; r jsonb; c public.presentation_controls; w public.work_items; before_ public.presentation_versions; v uuid;
begin
  perform app_private.readiness_lock(p_term_id);
  m := app_private.request_actor(p_term_id, true);
  select * into c from public.presentation_controls where work_item_id = p_announcement_id and term_id = p_term_id and kind = 'bulletin';
  if c.work_item_id is null or not app_private.can_post_announcement(p_term_id, m.id, c.target_kind, c.target_id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  payload := jsonb_build_array(p_term_id, p_announcement_id, p_definition, p_expected_version);
  r := app_private.begin_work_command('edit_announcement', p_request_id, payload);
  if r is not null then return r; end if;
  select * into w from public.work_items where id = p_announcement_id for update;
  select * into before_ from public.presentation_versions where control_id = p_announcement_id order by version desc limit 1;
  if w.archived_at is not null or before_.version is distinct from p_expected_version then
    raise exception using errcode = 'PT409', message = 'command_stale_version'; end if;
  perform app_private.check_announcement(p_term_id, p_definition, before_.definition);
  update public.work_items set updated_at = statement_timestamp() where id = w.id returning * into w;
  insert into public.presentation_versions(control_id, version, definition, previous_version, actor_id, reason)
    values (w.id, w.version, p_definition, before_.version, auth.uid(), 'Edited') returning id into v;
  perform app_private.confirm_own_announcement(p_term_id, w.id, w.version, v, p_definition);
  return app_private.finish_work_command(w, 'edit_announcement', p_request_id, payload,
    jsonb_build_object('id', w.id, 'version', w.version), '["presentation_version"]');
end $$;

-- Taken off everyone's list. The record stays, and unread notifications about it are cleared.
create function public.remove_announcement(p_term_id uuid, p_announcement_id uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.term_memberships; payload jsonb; r jsonb; c public.presentation_controls; w public.work_items;
begin
  perform app_private.readiness_lock(p_term_id);
  m := app_private.request_actor(p_term_id, true);
  select * into c from public.presentation_controls where work_item_id = p_announcement_id and term_id = p_term_id and kind = 'bulletin';
  if c.work_item_id is null or not app_private.can_post_announcement(p_term_id, m.id, c.target_kind, c.target_id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  payload := jsonb_build_array(p_term_id, p_announcement_id);
  r := app_private.begin_work_command('remove_announcement', p_request_id, payload);
  if r is not null then return r; end if;
  update public.work_items set archived_at = coalesce(archived_at, statement_timestamp()) where id = p_announcement_id returning * into w;
  update public.notifications set read_at = statement_timestamp(), version = version + 1
    where target_kind = 'portal' and target_id = p_announcement_id and kind = 'announcement' and read_at is null;
  return app_private.finish_work_command(w, 'remove_announcement', p_request_id, payload,
    jsonb_build_object('id', w.id, 'version', w.version), '["archived_at"]');
end $$;

-- The old draft-and-publish steps would overwrite an announcement, so they no longer take announcements.
CREATE OR REPLACE FUNCTION public.save_presentation_draft(p_term_id uuid, p_kind text, p_target_kind text, p_target_id uuid, p_definition jsonb, p_base_version integer, p_expected_version integer, p_request_id uuid, p_rollback_version_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if p_kind='bulletin'then
  raise exception using errcode='55000',message='command_dependency_blocked';
 end if;
 return app_private.save_presentation_before_bulletin_completion(p_term_id,p_kind,p_target_kind,p_target_id,p_definition,p_base_version,p_expected_version,p_request_id,p_rollback_version_id);
end$function$;

CREATE OR REPLACE FUNCTION public.publish_presentation_configuration(p_draft_id uuid, p_expected_version integer, p_review_hash text, p_reason text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare d public.presentation_drafts;m public.term_memberships;begin
 select *into d from public.presentation_drafts where id=p_draft_id and actor_id=auth.uid();
 if d.kind='bulletin'then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 if d.kind='retention'then
  perform app_private.readiness_lock(d.term_id);m:=app_private.presentation_actor(d.term_id,d.kind,d.target_kind,d.target_id,true);perform app_private.validate_presentation(d.kind,d.definition);
  if not app_private.retention_approved(d.term_id,d.definition,m.id)then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 end if;
 return app_private.publish_presentation_before_retention(p_draft_id,p_expected_version,p_review_hash,p_reason,p_request_id);
end$function$;

revoke all on function app_private.can_post_announcement(uuid, uuid, text, uuid), app_private.announcement_audience(uuid, text, uuid),
  app_private.check_announcement(uuid, jsonb, jsonb), app_private.confirm_own_announcement(uuid, uuid, integer, uuid, jsonb),
  public.post_announcement(uuid, text, uuid, jsonb, uuid), public.edit_announcement(uuid, uuid, jsonb, integer, uuid),
  public.remove_announcement(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.post_announcement(uuid, text, uuid, jsonb, uuid), public.edit_announcement(uuid, uuid, jsonb, integer, uuid),
  public.remove_announcement(uuid, uuid, uuid) to authenticated;

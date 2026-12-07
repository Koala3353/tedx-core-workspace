-- Borrow equipment service (owner decision, 2026-12-07).
-- Adds what a new request service needs and what Logistics needs to receive one:
--  * public.create_request_service: a full admin creates a new general (ordinary) request service with
--    placeholder form and workflow, exactly like the seeded templates. Everything else (receiver, contacts,
--    lead time, form, workflow, opening) still goes through the existing Service setup commands.
--    Recorded as a process change (same control, history and audit event as publish_process_change).
--  * request_types.min_contacts: a service may run with one receiving contact (min_contacts = 1).
--    Every other service keeps the two-contact rule.
--  * request_types.backup_reviewer_role: holders of this term role (for example tedx_pm) may review and
--    pick up requests of this one service when the receiving committee cannot. Scoped to that service
--    and its receiving committee only; no other unit or service gains review authority.
-- Both new columns are set at creation and cannot change afterwards.
begin;

alter table public.request_types
  add column min_contacts smallint not null default 2 check (min_contacts in (1, 2)),
  add column backup_reviewer_role text check (backup_reviewer_role is null or backup_reviewer_role ~ '^[a-z][a-z0-9_]{0,59}$');

alter table public.request_types drop constraint request_types_check;
alter table public.request_types add constraint request_types_check check (not live_enabled or (authority_confirmed
  and receiving_unit_id is not null and primary_contact_id is not null and (backup_contact_id is not null or min_contacts = 1)
  and form_version_id is not null and workflow_version_id is not null));

create or replace function app_private.guard_request_type() returns trigger
language plpgsql set search_path = '' as $$begin
 if tg_op='UPDATE' and (new.id<>old.id or new.term_id<>old.term_id or new.organization_id<>old.organization_id or new.stable_key<>old.stable_key or new.governed_kind<>old.governed_kind or new.payload_classification<>old.payload_classification
  or new.min_contacts<>old.min_contacts or new.backup_reviewer_role is distinct from old.backup_reviewer_role) then raise exception using errcode='55000',message='command_published_immutable';end if;
 if new.form_version_id is not null and not exists(select 1 from public.form_versions where id=new.form_version_id and request_type_id=new.id and state='published' and restricted=(new.payload_classification='restricted')) then raise exception using errcode='22023',message='command_validation_failed';end if;
 if new.workflow_version_id is not null and not exists(select 1 from public.workflow_versions where id=new.workflow_version_id and request_type_id=new.id and state='published') then raise exception using errcode='22023',message='command_validation_failed';end if;
 return new;end$$;

-- Contacts are ready: an active primary, and an active distinct backup unless the service runs with one contact.
create function app_private.request_contacts_ready(t public.request_types) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.primary_contact_id is not null and app_private.request_contact_active(t, t.primary_contact_id)
    and case when t.backup_contact_id is null then t.min_contacts = 1
      else t.backup_contact_id <> t.primary_contact_id and app_private.request_contact_active(t, t.backup_contact_id) end
$$;

-- Backup reviewer: a current term-scoped holder of the backup role of a general service received by this unit.
-- Mirrors workflow_role's membership, account, term and workspace checks; returns the role assignment used
-- as review authority. p_type narrows it to one service. PL/pgSQL so its plan is cached across calls.
create function app_private.service_backup_reviewer(term uuid, member uuid, unit uuid, authority uuid default null, p_type uuid default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare result uuid;
begin
 -- Cheap pre-check on base tables: most members hold no backup role for this unit (this runs per member in reads).
 if not exists(select 1 from public.request_types rt join public.roles ro on ro.term_id=rt.term_id and ro.code=rt.backup_reviewer_role
   join public.role_assignments ra on ra.role_id=ro.id and ra.term_membership_id=member and ra.scope_type='term' and ra.status='active'
   where rt.term_id=term and rt.receiving_unit_id=unit and rt.archived_at is null and (p_type is null or rt.id=p_type)) then return null; end if;
 select a.id into result from app_private.effective_role_assignments a join public.roles role on role.id=a.role_id and role.state='active' and role.term_id=term
 join public.request_types rt on rt.term_id=term and rt.receiving_unit_id=unit and rt.archived_at is null and rt.governed_kind='general'
  and rt.backup_reviewer_role=role.code and (p_type is null or rt.id=p_type)
 join public.term_memberships m on m.id=a.term_membership_id join public.members person on person.id=m.member_id
 join public.terms t on t.id=m.term_id and t.state='active' join public.organizations org on org.id=t.organization_id and org.state='active'
 join public.org_units u on u.id=unit and u.term_id=term and u.archived_at is null and u.review_service
 where a.term_id=term and a.term_membership_id=member and a.scope_type='term' and a.status='active'
 and (authority is null or a.id=authority) and a.effective_from<=statement_timestamp() and a.effective_to>statement_timestamp()
 and m.status='active' and m.membership_kind='core' and m.joined_at<=statement_timestamp() and m.ends_at>statement_timestamp() and person.account_state='active' and person.auth_user_id is not null
 and (statement_timestamp() at time zone 'Asia/Manila')::date between t.starts_on and t.closes_on
 and exists(select 1 from app_private.effective_role_assignments wa join public.roles wr on wr.id=wa.role_id and wr.state='active' join public.role_permissions wp on wp.role_id=wr.id and wp.capability='workspace.read' and wp.allowed_scope='term' where wa.term_membership_id=m.id and wa.scope_type='term' and wa.status='active' and wa.effective_from<=statement_timestamp() and wa.effective_to>statement_timestamp())
 order by a.id limit 1;
 return result;
end$$;

-- Unchanged committee rule first; the backup role only when the member has no committee authority and the unit
-- receives a service with a backup role. PL/pgSQL so the plans are cached: catalog reads call this per member.
create or replace function app_private.workflow_role(term uuid, member uuid, unit uuid, authority uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
 select a.id into result from app_private.effective_role_assignments a join public.roles role on role.id=a.role_id and role.state='active'
 join public.role_permissions p on p.role_id=role.id and p.capability='department.review'and p.allowed_scope='unit'
 join public.term_memberships m on m.id=a.term_membership_id join public.members person on person.id=m.member_id
 join public.terms t on t.id=m.term_id and t.state='active'join public.organizations org on org.id=t.organization_id and org.state='active'
 join public.org_units u on u.id=a.unit_id and u.archived_at is null and u.review_service
 where a.term_id=term and a.term_membership_id=member and a.unit_id=unit and a.scope_type='unit'and a.status='active'
 and(authority is null or a.id=authority)and a.effective_from<=statement_timestamp()and a.effective_to>statement_timestamp()
 and m.status='active'and m.membership_kind='core'and m.joined_at<=statement_timestamp()and m.ends_at>statement_timestamp()and person.account_state='active'and person.auth_user_id is not null
 and(statement_timestamp()at time zone'Asia/Manila')::date between t.starts_on and t.closes_on
 and exists(select 1 from app_private.effective_role_assignments wa join public.roles wr on wr.id=wa.role_id and wr.state='active'join public.role_permissions wp on wp.role_id=wr.id and wp.capability='workspace.read'and wp.allowed_scope='term'where wa.term_membership_id=m.id and wa.scope_type='term'and wa.status='active'and wa.effective_from<=statement_timestamp()and wa.effective_to>statement_timestamp())
 and exists(select 1 from public.unit_memberships d where d.term_membership_id=m.id and d.unit_id=unit and d.status='active'and d.effective_from<=statement_timestamp()and d.effective_to>statement_timestamp())order by a.id limit 1;
 if result is null then result:=app_private.service_backup_reviewer(term,member,unit,authority); end if;
 return result;
end$$;

-- Receiving heads manage the workflow as before; backup reviewers may also pick up requests of their service.
create or replace function app_private.workflow_manager(r public.requests, m public.term_memberships) returns boolean
language sql security definer set search_path = '' as $$
 select m.member_id<>(select owner_member_id from public.work_items where id=r.work_item_id)
 and((app_private.workflow_role(r.term_id,m.id,r.receiving_unit_id)is not null
  and exists(select 1 from public.unit_memberships d where d.term_membership_id=m.id and d.unit_id=r.receiving_unit_id and d.deployment_type='head'and d.status='active'and d.effective_from<=statement_timestamp()and d.effective_to>statement_timestamp()))
  or app_private.service_backup_reviewer(r.term_id,m.id,r.receiving_unit_id,null,r.request_type_id)is not null)
$$;

create or replace function app_private.request_route_ready(t public.request_types) returns boolean
language sql stable security definer set search_path = '' as $$
 select t.live_enabled and t.authority_confirmed and t.archived_at is null and exists(select 1 from public.terms where id=t.term_id and state='active')
 and exists(select 1 from public.org_units where id=t.receiving_unit_id and term_id=t.term_id and archived_at is null and review_service)
 and app_private.request_contacts_ready(t)
$$;

create or replace function app_private.request_service_ready(t public.request_types) returns boolean
language sql stable security definer set search_path = '' as $$
 select t.live_enabled and t.authority_confirmed and t.archived_at is null
 and exists(select 1 from public.terms where id=t.term_id and state='active')
 and exists(select 1 from public.org_units where id=t.receiving_unit_id and term_id=t.term_id and archived_at is null and review_service)
 and app_private.request_contacts_ready(t)
 and exists(select 1 from public.form_versions where id=t.form_version_id and state='published') and exists(select 1 from public.workflow_versions where id=t.workflow_version_id and state='published')
 and not exists(select 1 from public.workflow_versions v cross join lateral jsonb_array_elements(v.definition_json->'stages') s where v.id=t.workflow_version_id and (
  (s->>'review'<>'none' and jsonb_array_length(s->'reviewers')=0)
  or exists(select 1 from jsonb_array_elements_text(s->'reviewers') r where not app_private.request_contact_active(t,r::uuid)
   and app_private.service_backup_reviewer(t.term_id,r::uuid,t.receiving_unit_id,null,t.id) is null)
  or exists(select 1 from jsonb_array_elements_text(s->'entryFields') k where not exists(select 1 from public.form_versions f cross join lateral jsonb_array_elements(f.schema_json->'fields') field where f.id=t.form_version_id and field->>'key'=k))))
 and(t.governed_kind='general'
  or(t.governed_kind='fin'and exists(select 1 from public.finance_authorization_policies p where p.request_type_id=t.id and p.workflow_version_id=t.workflow_version_id and p.effective_from<=statement_timestamp()and p.effective_to>statement_timestamp()))
  or(t.governed_kind='mcd'and exists(select 1 from public.publicity_review_policies p where p.request_type_id=t.id and p.workflow_version_id=t.workflow_version_id and p.effective_from<=statement_timestamp()and p.effective_to>statement_timestamp())))
$$;

create or replace function app_private.service_open_problems(t public.request_types) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare problems text[] := '{}';
begin
  if t.receiving_unit_id is null or not exists (select 1 from public.org_units u where u.id = t.receiving_unit_id and u.archived_at is null) then
    problems := problems || 'committee'::text;
  elsif not exists (select 1 from public.org_units u where u.id = t.receiving_unit_id and u.review_service) then
    problems := problems || 'review_service'::text;
  end if;
  if not app_private.request_contacts_ready(t) then problems := problems || 'contacts'::text; end if;
  if t.lead_time_days is null then problems := problems || 'lead_time'::text; end if;
  if not exists (select 1 from public.form_versions f where f.id = t.form_version_id and f.state = 'published') then
    problems := problems || 'form'::text;
  end if;
  if cardinality(problems) = 0 and app_private.service_reviewer(t) is null then problems := problems || 'reviewer'::text; end if;
  if t.governed_kind = 'fin' and not app_private.sensitive_category_ready(t.term_id, 'finance')
    and exists (select 1 from public.privacy_sensitive_categories c where c.term_id = t.term_id and c.category = 'finance') then
    problems := problems || 'finance_privacy'::text;
  end if;
  return problems;
end;
$$;

create or replace function app_private.p46_read_preview_process_change(p_term_id uuid, p_kind text, p_values jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.term_memberships;v jsonb;previous jsonb;problem text;allowed text[];change_id uuid;phase public.event_phases;s public.status_definitions;t public.request_types;u uuid;chosen_prefix text;counter public.tracking_counters;n integer;begin
 m:=app_private.organization_actor(p_term_id);v:=public.read_process_admin(p_term_id);
 allowed:=case p_kind when 'phase'then array['id','title','startsOn','endsOn','active','order']when 'status'then array['id','label','color','order']when 'service'then array['id','label','need','unitId','primary','backup','officialUrl','leadDays','leadText','guestEligible','prefix']else null end;
 if allowed is null or not coalesce(app_private.definition_keys(p_values,allowed),false)then problem:='unsupported_fields';else
 begin
 change_id:=(p_values->>'id')::uuid;
 if change_id is null then problem:='missing_target';
 elsif p_kind='phase'then
  select *into phase from public.event_phases where event_phases.id=change_id;previous:=to_jsonb(phase);
  if phase.id is not null and phase.term_id<>p_term_id then problem:='target_unavailable';
  elsif not coalesce(app_private.definition_text(p_values->'title',200),false)or jsonb_typeof(p_values->'active')is distinct from 'boolean'or jsonb_typeof(p_values->'order')is distinct from 'number'or(p_values->>'order')::numeric not between 0 and 1000 or trunc((p_values->>'order')::numeric)<>(p_values->>'order')::numeric
   or p_values->>'startsOn'is null or p_values->>'endsOn'is null or not isfinite((p_values->>'startsOn')::date)or not isfinite((p_values->>'endsOn')::date)
   or(p_values->>'startsOn')::date>(p_values->>'endsOn')::date or not exists(select 1 from public.terms where terms.id=p_term_id and(p_values->>'startsOn')::date>=starts_on and(p_values->>'endsOn')::date<=closes_on)then problem:='invalid_phase_dates';
  elsif(p_values->>'active')::boolean and exists(select 1 from public.event_phases where term_id=p_term_id and active and event_phases.id<>change_id)then problem:='active_phase_exists';end if;
 elsif p_kind='status'then
  select *into s from public.status_definitions where status_definitions.id=change_id and term_id=p_term_id;previous:=to_jsonb(s);
  if s.id is null then problem:='target_unavailable';elsif not coalesce(app_private.definition_text(p_values->'label',120),false)or coalesce(p_values->>'color','')not in('#252624','#b82320','#62665f')or jsonb_typeof(p_values->'order')is distinct from 'number'or(p_values->>'order')::numeric not between 0 and 1000 or trunc((p_values->>'order')::numeric)<>(p_values->>'order')::numeric then problem:='invalid_label_or_contrast';end if;
 elsif p_kind='service'then
  select *into t from public.request_types where request_types.id=change_id and term_id=p_term_id and archived_at is null;previous:=to_jsonb(t);u:=(p_values->>'unitId')::uuid;chosen_prefix:=p_values->>'prefix';
  select *into counter from public.tracking_counters where term_id=p_term_id and namespace_key=case t.governed_kind when 'general'then 'service:'||u::text when 'fin'then 'FIN'else 'MCD'end;
  if t.id is null then problem:='target_unavailable';
  elsif t.governed_kind<>'general'and u is distinct from t.receiving_unit_id then problem:='protected_routing';
  elsif counter.id is not null and chosen_prefix is distinct from counter.prefix then problem:='issued_prefix_immutable';
  elsif counter.id is null and t.governed_kind='general'and(chosen_prefix is null or chosen_prefix!~'^[A-Z]{2,6}$'or chosen_prefix in('FIN','MCD'))then problem:='invalid_or_reserved_prefix';
  elsif counter.id is null and exists(select 1 from public.tracking_counters where term_id=p_term_id and tracking_counters.prefix=chosen_prefix)then problem:='prefix_in_use';
  elsif not coalesce(app_private.definition_text(p_values->'label',200),false)or not coalesce(app_private.definition_text(p_values->'need',1000),false)or jsonb_typeof(p_values->'guestEligible')is distinct from 'boolean'or jsonb_typeof(p_values->'leadText')is distinct from 'string'or length(p_values->>'leadText')>500
   or jsonb_typeof(p_values->'leadDays')is distinct from 'number'or(p_values->>'leadDays')::numeric not between 0 and 365 or trunc((p_values->>'leadDays')::numeric)<>(p_values->>'leadDays')::numeric then problem:='invalid_service';
  elsif not exists(select 1 from public.org_units where org_units.id=u and term_id=p_term_id and review_service and archived_at is null)then problem:='service_unit_unavailable';
  elsif u is distinct from t.receiving_unit_id and exists(select 1 from public.requests where request_type_id=t.id)then problem:='pinned_routing_exists';
  else
   t.receiving_unit_id:=u;t.primary_contact_id:=(p_values->>'primary')::uuid;t.backup_contact_id:=(p_values->>'backup')::uuid;
   if not app_private.request_contacts_ready(t)then problem:='inactive_or_missing_contact';
   elsif p_values->>'officialUrl'is not null and not app_private.form_url(p_values->>'officialUrl')then problem:='invalid_official_link';end if;
  end if;
 end if;
 exception when data_exception or integrity_constraint_violation then problem:='invalid_configuration';end;
 end if;
 return jsonb_build_object('version',v->'version','valid',problem is null,'problem',problem,'previous',previous,'proposed',p_values,
  'fingerprint',encode(sha256(convert_to(jsonb_build_array(p_kind,p_values,v->'version',previous)::text,'UTF8')),'hex'),
  'notice','Display changes grant no approval or access. Existing IDs, issued references, pinned submissions and live activation are preserved.');
end$function$;

-- A full admin creates a new ordinary request service. It starts closed with the same placeholder form and
-- workflow as the seeded templates; Service setup configures and opens it.
create function public.create_request_service(p_term_id uuid, p_stable_key text, p_label text, p_need text,
  p_min_contacts integer, p_backup_reviewer_role text, p_reason text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.term_memberships; payload jsonb; result jsonb; control uuid; w public.work_items; status uuid;
  t public.request_types; f uuid; wf uuid; proposed jsonb;
begin
  perform app_private.readiness_lock(p_term_id);
  m := app_private.organization_actor(p_term_id, true);
  payload := jsonb_build_array(p_term_id, p_stable_key, p_label, p_need, p_min_contacts, p_backup_reviewer_role, p_reason);
  result := app_private.begin_work_command('create_request_service', p_request_id, payload);
  if result is not null then return result; end if;
  if p_stable_key is null or p_stable_key !~ '^[a-z][a-z0-9_]{2,59}$' or p_stable_key in ('general', 'fin', 'mcd')
    or not coalesce(app_private.definition_text(to_jsonb(p_label), 200), false)
    or not coalesce(app_private.definition_text(to_jsonb(p_need), 1000), false)
    or p_min_contacts is null or p_min_contacts not in (1, 2)
    or p_reason is null or length(btrim(p_reason)) not between 1 and 2000
    or (p_backup_reviewer_role is not null and not exists (select 1 from public.roles r
      where r.term_id = p_term_id and r.code = p_backup_reviewer_role and r.state = 'active')) then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  if exists (select 1 from public.request_types where term_id = p_term_id and stable_key = p_stable_key) then
    raise exception using errcode = '23505', message = 'command_conflict';
  end if;

  insert into public.request_types(organization_id, term_id, stable_key, label, need, governed_kind, payload_classification,
    process_note, min_contacts, backup_reviewer_role)
    values (m.organization_id, p_term_id, p_stable_key, btrim(p_label), p_need, 'general', 'ordinary',
      'Set up in Service setup. Opens once the receiving committee, contacts, lead time, form and reviewer are confirmed.',
      p_min_contacts, p_backup_reviewer_role)
    returning * into t;
  insert into public.form_versions(request_type_id, version, state, restricted, published_at, schema_json)
    values (t.id, 1, 'published', false, statement_timestamp(), jsonb_build_object('schemaVersion', 1,
      'sections', jsonb_build_array(jsonb_build_object('key', 'need', 'label', 'Your support need')),
      'fields', jsonb_build_array(jsonb_build_object('key', 'purpose', 'section', 'need', 'label', 'What do you need?',
        'help', 'Describe the purpose without passwords, financial figures or private case notes.', 'type', 'long_text',
        'classification', 'ordinary', 'required', true, 'maxLength', 2000))))
    returning id into f;
  insert into public.workflow_versions(request_type_id, version, state, published_at, definition_json)
    values (t.id, 1, 'published', statement_timestamp(),
      '{"schemaVersion":1,"stages":[{"key":"triage","label":"Unconfirmed triage","review":"one","reviewers":[],"outcome":"pending","entryFields":["purpose"],"reminderDays":7}]}')
    returning id into wf;
  update public.request_types set form_version_id = f, workflow_version_id = wf where id = t.id returning * into t;

  -- Same control, history and audit trail as publish_process_change.
  select work_item_id into control from public.process_control where term_id = p_term_id;
  if control is null then
    insert into public.status_definitions(organization_id, term_id, resource_kind, stable_key, semantic_category, label)
      values (m.organization_id, p_term_id, 'announcement', 'draft', 'draft', 'Draft') on conflict (term_id, resource_kind, stable_key) do nothing;
    select status_definitions.id into status from public.status_definitions where term_id = p_term_id and resource_kind = 'announcement' and stable_key = 'draft';
    insert into public.work_items(organization_id, term_id, kind, title, classification, owner_member_id, owner_display_name, status_id)
      values (m.organization_id, p_term_id, 'announcement', 'Process configuration control', 'restricted', m.member_id,
        (select display_name from public.members where members.id = m.member_id), status)
      returning * into w;
    insert into public.announcements(work_item_id, organization_id, term_id) values (w.id, w.organization_id, w.term_id);
    insert into public.process_control values (p_term_id, w.id);
  else
    update public.work_items set updated_at = statement_timestamp() where work_items.id = control returning * into w;
  end if;
  proposed := jsonb_build_object('action', 'create', 'id', t.id, 'key', t.stable_key, 'label', t.label, 'need', t.need,
    'minContacts', t.min_contacts, 'backupReviewerRole', t.backup_reviewer_role);
  insert into public.process_changes values (p_term_id, w.version, 'service', t.id, null, proposed, btrim(p_reason), auth.uid(), statement_timestamp());
  return app_private.finish_work_command(w, 'create_request_service', p_request_id, payload,
    jsonb_build_object('typeId', t.id, 'key', t.stable_key, 'formVersionId', f, 'workflowVersionId', wf, 'version', w.version),
    '["process_configuration","request_service_created"]');
end;
$$;

revoke all on function app_private.guard_request_type(), app_private.request_contacts_ready(public.request_types),
  app_private.service_backup_reviewer(uuid, uuid, uuid, uuid, uuid), app_private.workflow_role(uuid, uuid, uuid, uuid),
  app_private.workflow_manager(public.requests, public.term_memberships), app_private.request_route_ready(public.request_types),
  app_private.request_service_ready(public.request_types), app_private.service_open_problems(public.request_types),
  app_private.p46_read_preview_process_change(uuid, text, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.create_request_service(uuid, text, text, text, integer, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_request_service(uuid, text, text, text, integer, text, text, uuid) to authenticated;

commit;

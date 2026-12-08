-- View as member for committee heads.
-- Before: only full admins (admin.configure + roles.manage) could preview a real member; heads got
-- sample data only. Now a head can preview the regular members of the committee(s) they head:
--  * the directory lists only those members (no PMs/admins, no other heads, nobody from other committees);
--  * Today and Tasks show the member's real view, but any work item the head could not open
--    themselves is shown as "Outside your committee" with no title, owner or committee;
--  * notifications stay private to the member (admins only, as before).
-- Every preview is still audited in app_private.member_view_audit. The directory also says whether a
-- person is a head, so an admin previewing a head sees the head's tabs.
begin;

-- Who may preview whom: full admins see everyone; heads see the units they head.
create or replace function app_private.preview_scope(p_term uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.term_memberships; units uuid[];
begin
  m := app_private.request_actor(p_term, false);
  if public.has_capability(p_term, 'admin.configure') and public.has_capability(p_term, 'roles.manage') then
    return jsonb_build_object('admin', true, 'viewer', m.id, 'units', '[]'::jsonb);
  end if;
  select coalesce(array_agg(distinct d.unit_id), '{}') into units
    from public.unit_memberships d join public.org_units u on u.id = d.unit_id and u.archived_at is null
    where d.term_membership_id = m.id and d.status = 'active'
      and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
      and public.has_capability(p_term, 'committee.manage', d.unit_id);
  if cardinality(units) = 0 then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  return jsonb_build_object('admin', false, 'viewer', m.id, 'units', to_jsonb(units));
end $$;

-- A person who holds a leadership capability (admin, roles, committee head) in this term.
create or replace function app_private.preview_privileged(p_membership uuid, p_caps text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from app_private.effective_role_assignments a
    join public.role_permissions rp on rp.role_id = a.role_id
    where a.term_membership_id = p_membership and a.status = 'active'
      and a.effective_from <= statement_timestamp() and a.effective_to > statement_timestamp()
      and rp.capability = any(p_caps))
$$;

-- Seated as a committee head or in leadership (counts before they first sign in, when the
-- permissions above are not live yet).
create or replace function app_private.preview_seat_tier(p_membership uuid, p_tiers text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from app_private.tedx_seats s join app_private.tedx_positions p on p.role_id = s.role_id
    where s.membership_id = p_membership and not s.revoked and s.ends_at > statement_timestamp() and p.tier = any(p_tiers))
$$;

-- A regular member of one of the given units (for a head's preview).
create or replace function app_private.preview_in_units(p_membership uuid, p_units uuid[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.unit_memberships d
    where d.term_membership_id = p_membership and d.unit_id = any(p_units) and d.status = 'active'
      and d.effective_to > statement_timestamp())
    and not app_private.preview_privileged(p_membership, array['admin.configure','roles.manage','committee.manage'])
    and not app_private.preview_seat_tier(p_membership, array['head','leadership'])
$$;

create or replace function public.read_member_directory_for_preview(p_term_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare scope jsonb; admin boolean; units uuid[]; viewer uuid; people jsonb;
begin
  scope := app_private.preview_scope(p_term_id);
  admin := (scope->>'admin')::boolean; viewer := (scope->>'viewer')::uuid;
  units := array(select jsonb_array_elements_text(scope->'units')::uuid);
  with roster as materialized(
    select tm.id membership_id, m.display_name, m.account_state, m.auth_user_id
    from public.term_memberships tm join public.members m on m.id = tm.member_id
    where tm.term_id = p_term_id and tm.membership_kind = 'core' and tm.status in ('active','pending')
      and (admin or app_private.preview_in_units(tm.id, units))),
  seat as(
    select distinct on (s.membership_id) s.membership_id, r.name role_name, u.code unit_code, u.name unit_name
    from app_private.tedx_seats s join app_private.tedx_positions p on p.role_id = s.role_id join public.roles r on r.id = s.role_id
      left join public.org_units u on u.id = p.unit_id
    where s.term_id = p_term_id and not s.revoked and s.ends_at > statement_timestamp()
    order by s.membership_id, case p.tier when 'leadership' then 0 when 'head' then 1 else 2 end, s.starts_at, s.id),
  unit as(
    select distinct on (d.term_membership_id) d.term_membership_id membership_id, u.code unit_code, u.name unit_name
    from public.unit_memberships d join public.org_units u on u.id = d.unit_id and u.archived_at is null
    where d.term_id = p_term_id and d.status = 'active' and d.effective_to > statement_timestamp()
      and (admin or d.unit_id = any(units))
    order by d.term_membership_id, case d.deployment_type when 'head' then 0 else 1 end, d.effective_from, d.id)
  select coalesce(jsonb_agg(jsonb_build_object('membershipId', r.membership_id, 'name', r.display_name,
      'committee', coalesce(seat.unit_name, unit.unit_name), 'committeeCode', coalesce(seat.unit_code, unit.unit_code),
      'position', seat.role_name, 'signedIn', r.auth_user_id is not null and r.account_state = 'active',
      'isSelf', r.membership_id = viewer,
      'isHead', app_private.preview_privileged(r.membership_id, array['committee.manage']) or app_private.preview_seat_tier(r.membership_id, array['head']))
    order by coalesce(seat.unit_name, unit.unit_name) nulls last, r.display_name, r.membership_id), '[]'::jsonb)
  into people
  from roster r left join seat on seat.membership_id = r.membership_id left join unit on unit.membership_id = r.membership_id;
  return jsonb_build_object('members', people, 'scope', case when admin then 'all' else 'committee' end);
end $$;

-- Hides items in a head's preview that the head could not open themselves (run as the head).
create or replace function app_private.preview_limit_to_viewer(v jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare item jsonb; out jsonb := '[]'::jsonb; wid uuid;
begin
  if v is null or jsonb_typeof(v->'items') is distinct from 'array' then return v; end if;
  for item in select e from jsonb_array_elements(v->'items') e loop
    wid := case when coalesce(item->>'id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (item->>'id')::uuid end;
    if wid is not null and exists(select 1 from public.work_items w where w.id = wid)
       and not coalesce(public.can_access_work(wid, 'detail'), false) then
      item := item || jsonb_build_object('title', 'Outside your committee')
        || (select coalesce(jsonb_object_agg(k, case when k = 'reference' then 'null'::jsonb else '"Hidden"'::jsonb end), '{}'::jsonb)
            from unnest(array['owner','person','committee','action','reference','summary','body']) k where item ? k);
    end if;
    out := out || jsonb_build_array(item);
  end loop;
  return jsonb_set(v, '{items}', out);
end $$;

create or replace function public.preview_member_view(p_term_id uuid, p_membership_id uuid, p_view text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  scope jsonb; admin boolean; units uuid[]; viewer_id uuid;
  target public.term_memberships; target_name text; subject uuid;
  result jsonb; target_admin boolean:=false; failed text; captured jsonb:='[]'; before_ids uuid[]; redacted uuid[]:='{}'; reads integer:=0;
  saved_sub text:=current_setting('request.jwt.claim.sub',true);
  saved_role text:=current_setting('request.jwt.claim.role',true);
  saved_claims text:=current_setting('request.jwt.claims',true);
begin
  scope := app_private.preview_scope(p_term_id);
  admin := (scope->>'admin')::boolean; viewer_id := (scope->>'viewer')::uuid;
  units := array(select jsonb_array_elements_text(scope->'units')::uuid);
  if p_view is null or p_view not in ('today','work','notifications') or p_membership_id is null then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  select tm.* into target from public.term_memberships tm
    where tm.id=p_membership_id and tm.term_id=p_term_id and tm.membership_kind='core';
  if target.id is null then raise exception using errcode='22023',message='command_validation_failed'; end if;
  -- Heads: their own committee's regular members only, and never their notifications.
  if not admin and (p_view = 'notifications' or not app_private.preview_in_units(target.id, units)) then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  select m.display_name,case when m.account_state='active' then m.auth_user_id end into target_name,subject
    from public.members m where m.id=target.member_id;

  if subject is null then
    insert into app_private.member_view_audit(term_id,viewer_membership_id,target_membership_id,view,outcome)
      values(p_term_id,viewer_id,target.id,p_view,'not_signed_in_yet');
    return jsonb_build_object('state','not_signed_in_yet','view',p_view,
      'member',jsonb_build_object('membershipId',target.id,'name',target_name));
  end if;

  select coalesce(array_agg(e.id),'{}') into before_ids from public.restricted_access_events e
    where e.actor_id=subject and e.occurred_at>=statement_timestamp();
  begin
    -- Nothing written in this block survives: it always ends in the rollback below.
    perform set_config('request.jwt.claim.sub',subject::text,true);
    perform set_config('request.jwt.claim.role','authenticated',true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',subject,'role','authenticated')::text,true);
    target_admin:=public.has_capability(p_term_id,'admin.configure') and public.has_capability(p_term_id,'roles.manage');
    result:=case p_view
      when 'today' then public.read_overview(p_term_id)
      when 'work' then public.read_owned_tasks(p_term_id,1)
      else public.read_notification_groups(p_term_id,1) end;
    select coalesce(jsonb_agg(to_jsonb(e)),'[]') into captured from public.restricted_access_events e
      where e.actor_id=subject and e.occurred_at>=statement_timestamp() and not e.id=any(before_ids);
    raise exception using errcode='P0001',message='member_preview_done';
  exception when others then
    if sqlerrm is distinct from 'member_preview_done' then failed:=sqlstate; result:=null; end if;
  end;
  perform set_config('request.jwt.claim.sub',coalesce(saved_sub,''),true);
  perform set_config('request.jwt.claim.role',coalesce(saved_role,''),true);
  perform set_config('request.jwt.claims',coalesce(saved_claims,''),true);

  insert into public.restricted_access_events(endpoint,actor_id,term_id,object_id,authority_assignments,outcome,correlation_id)
    select e->>'endpoint',auth.uid(),(e->>'term_id')::uuid,(e->>'object_id')::uuid,
      coalesce((select array_agg(a::uuid) from jsonb_array_elements_text(e->'authority_assignments') a),'{}'),e->>'outcome',(e->>'correlation_id')::uuid
    from jsonb_array_elements(case when failed is null then captured else '[]'::jsonb end) e;
  get diagnostics reads=row_count;
  if failed is null and result is not null then
    redacted:=app_private.preview_redacted_ids(result);
    result:=app_private.preview_redact(result);
    -- Back as the head: hide what the head could not open themselves.
    if not admin then result := app_private.preview_limit_to_viewer(result); end if;
  end if;

  insert into app_private.member_view_audit(term_id,viewer_membership_id,target_membership_id,view,outcome,target_is_admin,redacted_items,restricted_reads)
    values(p_term_id,viewer_id,target.id,p_view,case when failed is null then 'shown' else 'unavailable' end,coalesce(target_admin,false),redacted,reads);
  if failed is not null then
    return jsonb_build_object('state','unavailable','view',p_view,'code',failed,
      'member',jsonb_build_object('membershipId',target.id,'name',target_name));
  end if;
  return jsonb_build_object('state','ok','view',p_view,'targetIsAdmin',coalesce(target_admin,false),
    'member',jsonb_build_object('membershipId',target.id,'name',target_name),'data',result);
end $$;

revoke all on function app_private.preview_scope(uuid), app_private.preview_privileged(uuid, text[]), app_private.preview_seat_tier(uuid, text[]),
  app_private.preview_in_units(uuid, uuid[]), app_private.preview_limit_to_viewer(jsonb) from public, anon, authenticated;
revoke all on function public.read_member_directory_for_preview(uuid), public.preview_member_view(uuid, uuid, text) from public, anon;
grant execute on function public.read_member_directory_for_preview(uuid), public.preview_member_view(uuid, uuid, text) to authenticated;

commit;

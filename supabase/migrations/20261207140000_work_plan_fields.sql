begin;
-- Planning Gantt (round 10): the owner's planning sheet has Notes and Progress columns that work items
-- did not have. Both are optional and planning-only; they never change workflow state, review or due dates.
-- Dates keep their existing commands: update_work_schedule (planned start) and update_task / update_deliverable (due).
alter table public.work_items
 add column plan_notes text,
 add column plan_progress smallint;
alter table public.work_items add constraint work_plan_fields check(
 (plan_notes is null or (char_length(plan_notes) between 1 and 500))
 and (plan_progress is null or plan_progress between 0 and 100)
);

-- One read for the chart: the term's real dates (the chart spans them) and, per visible item, its planning
-- fields and whether the viewer may plan it. Same visibility as read_work_schedule; same authority as
-- update_work_schedule (app_private.schedule_authorized). Unknown or hidden ids are left out, never errors.
create function public.read_work_plan(p_term_id uuid,p_work_item_ids uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when exists(select 1 from public.term_memberships where id=public.current_term_membership(p_term_id) and membership_kind='core')
 and exists(select 1 from public.terms where id=p_term_id and state='active')
 then jsonb_build_object(
 'term',(select jsonb_build_object('startsOn',t.starts_on,'closesOn',t.closes_on) from public.terms t where t.id=p_term_id),
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'version',w.version,'notes',w.plan_notes,'progress',w.plan_progress,
 'canPlan',app_private.schedule_authorized(w)) order by w.id)
 from public.work_items w
 where w.term_id=p_term_id and w.id=any(p_work_item_ids[1:500]) and w.kind in ('task','deliverable')
 and public.can_access_work(w.id,'detail')),'[]'::jsonb))
 end
$$;

-- Notes and progress together, so one cell edit is one versioned command. Empty notes are stored as null.
create function public.update_work_plan(p_work_item_id uuid,p_notes text,p_progress integer,p_expected_version integer,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.work_items;payload jsonb;result jsonb;notes text:=nullif(btrim(coalesce(p_notes,'')),'');begin
 if (p_progress is not null and (p_progress<0 or p_progress>100)) or char_length(coalesce(notes,''))>500 then
 raise exception using errcode='22023',message='command_validation_failed';end if;
 select * into w from public.work_items where id=p_work_item_id;
 if not found or not app_private.schedule_authorized(w) then raise exception using errcode='42501',message='command_permission_denied';end if;
 -- Same lock order as update_work_schedule; reject old snapshots.
 perform app_private.dependency_lock(w.term_id);
 payload:=jsonb_build_array(p_work_item_id,notes,p_progress,p_expected_version);
 result:=app_private.begin_work_command('update_work_plan',p_request_id,payload);
 if result is not null then return result;end if;
 select * into w from public.work_items where id=p_work_item_id for update;
 if not app_private.schedule_authorized(w) then raise exception using errcode='42501',message='command_permission_denied';end if;
 if w.version is distinct from p_expected_version then raise exception using errcode='40001',message='command_stale_version';end if;
 if w.plan_notes is not distinct from notes and w.plan_progress is not distinct from p_progress::smallint then
 raise exception using errcode='22023',message='command_validation_failed';end if;
 update public.work_items set plan_notes=notes,plan_progress=p_progress where id=w.id returning * into w;
 return app_private.finish_work_command(w,'update_work_plan',p_request_id,payload,
 jsonb_build_object('workItemId',w.id,'version',w.version),'["plan_notes","plan_progress"]');
end$$;

revoke all on function public.read_work_plan(uuid,uuid[]),public.update_work_plan(uuid,text,integer,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.read_work_plan(uuid,uuid[]),public.update_work_plan(uuid,text,integer,integer,uuid) to authenticated;
commit;

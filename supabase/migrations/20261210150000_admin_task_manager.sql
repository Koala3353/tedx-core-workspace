-- PMs (full admins) manage every task (feature request 8556fdc4, follow-up comment: "easily
-- edit/delete tasks, permissions for these given to heads and pms, heads can only edit/delete for
-- their committee"). Heads already manage their own committee's tasks through committee.manage;
-- full admins only could when they headed the committee. task_manager drives edit rights, cancel
-- ("Delete task"), reassignment and the Committee tasks view, so adding full admins here covers it.
create or replace function app_private.task_manager(w public.work_items)
 returns boolean
 language sql
 stable
 set search_path to ''
as $function$
  select (w.lead_unit_id is not null and public.has_capability(w.term_id,'committee.manage',w.lead_unit_id))
    or exists(select 1 from public.tasks t where t.work_item_id=w.id and t.assigned_unit_id is not null and public.has_capability(w.term_id,'committee.manage',t.assigned_unit_id))
    or public.has_work_capability(w.id,'committee.manage')
    or app_private.full_admin(w.term_id)
$function$;

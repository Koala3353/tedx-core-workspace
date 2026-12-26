-- The deliverable page lists its own tasks, and the deliverables list shows how many are done.
-- Before this, read_tasks left the parent out, so people could see "tasks are still open" but not which ones.
--  * read_deliverable_tasks: the tasks inside one deliverable that the viewer may open, plus plain counts.
--  * read_deliverable_progress: counts only, for up to 50 deliverables the viewer can already see.
begin;

create function public.read_deliverable_tasks(p_work_item_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w public.work_items; result jsonb; today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  select * into w from public.work_items where id = p_work_item_id and kind = 'deliverable';
  if w.id is null or not public.can_access_work(w.id, 'summary') then
    perform app_private.record_content_read('read_deliverable', null::uuid, p_work_item_id, false);
    return null;
  end if;
  with kids as materialized (
    select c.id, c.title, c.due_on, c.due_at, t.workflow_state::text as state, t.assignee_id, t.assignee_name,
      public.can_access_work(c.id, 'detail') as visible
    from public.work_items c join public.tasks t on t.work_item_id = c.id
    where c.parent_work_item_id = w.id and c.archived_at is null
  )
  select jsonb_build_object(
    'total', count(*), 'done', count(*) filter (where state = 'done'), 'hidden', count(*) filter (where not visible),
    'items', coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'state', state, 'assigneeId', assignee_id,
        'assigneeName', assignee_name, 'dueOn', due_on, 'dueAt', due_at,
        'overdue', state not in ('done', 'cancelled') and coalesce(due_at < statement_timestamp(), due_on < today, false))
      order by (state in ('done', 'cancelled')), coalesce(due_at, (due_on + 1)::timestamp at time zone 'Asia/Manila') nulls last, id)
      filter (where visible), '[]'::jsonb))
  into result from kids;
  perform app_private.record_content_read('read_deliverable', w.term_id, w.id, true);
  return result;
end;
$$;

create function public.read_deliverable_progress(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 50 then
    raise exception using errcode = '22023', message = 'command_validation_failed';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id,
      'total', (select count(*) from public.work_items c join public.tasks t on t.work_item_id = c.id where c.parent_work_item_id = w.id and c.archived_at is null),
      'done', (select count(*) from public.work_items c join public.tasks t on t.work_item_id = c.id where c.parent_work_item_id = w.id and c.archived_at is null and t.workflow_state = 'done')))
    from public.work_items w
    where w.id = any (p_ids) and w.kind = 'deliverable' and public.can_access_work(w.id, 'summary')), '[]'::jsonb);
end;
$$;

revoke all on function public.read_deliverable_tasks(uuid), public.read_deliverable_progress(uuid[]) from public, anon, service_role;
grant execute on function public.read_deliverable_tasks(uuid), public.read_deliverable_progress(uuid[]) to authenticated;

commit;

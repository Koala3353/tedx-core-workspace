-- "Mark all as read" on /notifications, with Undo.
-- set_notification_group_read only changes one group (one href) and needs that group's version and
-- snapshot, so marking a long list read took one call per row. This adds one bulk command:
--   set_notifications_read(term, true,  null, key)  marks every unread update the caller may see read
--   set_notifications_read(term, false, ids,  key)  Undo: marks exactly those updates unread again
-- It only touches the caller's own notifications in that term and only rows notification_row() still
-- lets them see (same rule as the bell). Returns {read, ids, count}; ids is what Undo sends back.
-- Idempotent per request key, like the other notification commands.

create or replace function public.set_notifications_read(p_term_id uuid, p_read boolean, p_ids uuid[], p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare member uuid; payload jsonb; result jsonb; changed uuid[];
begin
  if p_term_id is null or p_read is null then raise exception using errcode='22023', message='command_validation_failed'; end if;
  if not public.has_capability(p_term_id, 'workspace.read') then raise exception using errcode='42501', message='command_permission_denied'; end if;
  member := public.current_term_membership(p_term_id);
  if member is null then raise exception using errcode='42501', message='command_permission_denied'; end if;
  -- Undo must name the rows; "mark all unread" is not a thing.
  if not p_read and (p_ids is null or cardinality(p_ids) = 0) then raise exception using errcode='22023', message='command_validation_failed'; end if;
  if p_ids is not null and cardinality(p_ids) > 2000 then raise exception using errcode='22023', message='command_validation_failed'; end if;

  payload := jsonb_build_array(p_term_id, p_read, p_ids);
  result := app_private.begin_work_command('set_notifications_read', p_request_id, payload);
  if result is not null then return result; end if;

  -- One bulk change per person at a time (the per-group command locks per group).
  perform pg_advisory_xact_lock(hashtextextended('notifications-bulk:' || member, 0));

  with target as (
    select n.id from public.notifications n
    where n.recipient_id = member
      and (p_ids is null or n.id = any(p_ids))
      and (case when p_read then n.read_at is null else n.read_at is not null end)
      and app_private.notification_row(n) is not null
    order by n.id
    for update
  ), done as (
    update public.notifications n
       set read_at = case when p_read then statement_timestamp() end, version = n.version + 1
      from target where n.id = target.id
    returning n.id
  )
  select coalesce(array_agg(id order by id), '{}'::uuid[]) into changed from done;

  return app_private.notification_receipt(p_term_id, 'set_notifications_read', p_request_id, payload,
    jsonb_build_object('read', p_read, 'ids', to_jsonb(changed), 'count', cardinality(changed)));
end
$$;

revoke all on function public.set_notifications_read(uuid, boolean, uuid[], uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_notifications_read(uuid, boolean, uuid[], uuid) to authenticated;

-- Round 10: richer Telegram message context. Adds three optional fields to the items the Telegram
-- sender formats (supabase/functions/_shared/notification-adapters/telegram-items.ts):
--   reason     why the alert was sent: assigned | due | overdue | review | sent_back | accepted | updated
--   committee  the lead committee's name (ordinary work only; restricted work shows nothing extra)
--   due        the Manila due date as YYYY-MM-DD, so the sender writes "Due tomorrow" / "Overdue since Fri, Dec 4"
-- Existing fields, tokens, filters and limits are unchanged. Older senders ignore the new fields, and the
-- new sender falls back to the "when" label when they are missing, so deploy order does not matter.

create or replace function app_private.telegram_reason(p_event text) returns text
language sql immutable set search_path='' as $$
  select case
    when p_event in ('create_task','assign_task','create_deliverable') then 'assigned'
    when p_event='work_due' then 'due'
    when p_event='work_overdue' then 'overdue'
    when p_event='submit_deliverable' then 'review'
    when p_event='reopen_deliverable' then 'sent_back'
    when p_event='accept_deliverable' then 'accepted'
    else 'updated' end;
$$;
revoke all on function app_private.telegram_reason(text) from public,anon,authenticated,service_role;

-- Same item as before plus committee and due. Restricted work still shows no title and no committee.
create or replace function app_private.telegram_work_item(p_link app_private.telegram_links,w public.work_items,p_today date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare due date:=coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date); item jsonb; committee text;
begin
  if w.classification='ordinary' and w.lead_unit_id is not null then
    select left(u.name,60) into committee from public.org_units u where u.id=w.lead_unit_id and u.archived_at is null;
  end if;
  item:=jsonb_build_object('kind',w.kind,'title',case when w.classification='ordinary' then left(w.title,120) end,
    'when',app_private.telegram_due_label(due,p_today),'path',w.kind||'s/'||w.id,
    'snooze',app_private.telegram_mint(p_link,'snooze',w.kind,w.id,null));
  if w.kind='task' then item:=item||jsonb_build_object('done',app_private.telegram_mint(p_link,'done','task',w.id,null)); end if;
  if committee is not null then item:=item||jsonb_build_object('committee',committee); end if;
  if due is not null then item:=item||jsonb_build_object('due',to_char(due,'YYYY-MM-DD')); end if;
  return item;
end;
$$;

-- Same selection as before (pending work assigned to the job's member, at most three), now also saying
-- why: the event of the newest notification for each item.
create or replace function public.telegram_job_items(p_id uuid,p_lease uuid) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare job app_private.telegram_jobs; link app_private.telegram_links; w public.work_items; r record; items jsonb:='[]';
  today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
begin
  select * into job from app_private.telegram_jobs where id=p_id and state='sending' and lease=p_lease
    and lease_until>statement_timestamp();
  if not found then return items; end if;
  select * into link from app_private.telegram_links where membership_id=job.membership_id and generation=job.generation
    and state='linked';
  if not found then return items; end if;
  for r in select distinct on (x.id) x.id,o.event_type from app_private.telegram_job_items i
      join public.notifications n on n.id=i.notification_id
      join public.work_items x on x.id=n.target_id and x.kind=n.target_kind
      left join public.outbox_jobs o on o.id=n.job_id
    where i.job_id=job.id and app_private.notification_pending(x) and app_private.notification_assignee(x)=job.membership_id
    order by x.id,n.created_at desc limit 3
  loop
    select * into w from public.work_items where id=r.id;
    items:=items||jsonb_build_array(app_private.telegram_work_item(link,w,today)
      ||jsonb_build_object('reason',app_private.telegram_reason(r.event_type)));
  end loop;
  return items;
end;
$$;

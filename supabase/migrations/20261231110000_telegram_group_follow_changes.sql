-- When an announcement is edited or removed, its post in the team's Telegram group follows.
begin;

alter table app_private.telegram_group_posts
  add column message_id bigint check(message_id>0),
  -- The version the group shows, or that was last tried.
  add column version integer not null default 0,
  add column removed boolean not null default false;

create or replace function app_private.telegram_group_next() returns jsonb
language plpgsql security definer set search_path='' as $$
declare g app_private.telegram_groups; job app_private.telegram_group_posts; d jsonb; author text; checked integer:=0; v integer; gone boolean;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('telegram-group',0)) then return null; end if;
  -- A first post that may have gone out is never repeated. A change to a known post is safe to try again.
  update app_private.telegram_group_posts set state=case when message_id is null then 'uncertain' when attempts>=4 then 'failed' else 'waiting' end,
    lease=null,lease_until=null,updated_at=statement_timestamp() where state='sending' and lease_until<=statement_timestamp();
  -- The announcement was edited or removed after it was posted.
  update app_private.telegram_group_posts p set state='waiting',attempts=0,run_at=statement_timestamp(),updated_at=statement_timestamp()
    from public.work_items w where w.id=p.announcement_id and p.message_id is not null and p.state in ('sent','failed') and not p.removed
      and (w.archived_at is not null or p.version<(select max(pv.version) from public.presentation_versions pv where pv.control_id=p.announcement_id));
  insert into app_private.telegram_group_posts(announcement_id,term_id)
    select c.work_item_id,c.term_id from public.presentation_controls c
      join app_private.telegram_groups t on t.term_id=c.term_id and t.active
      join public.work_items w on w.id=c.work_item_id and w.archived_at is null
      cross join lateral(select min(v.published_at) as at from public.presentation_versions v where v.control_id=c.work_item_id) posted
      where c.kind='bulletin' and c.target_kind='term' and c.target_id=c.term_id
        and posted.at>=t.since and posted.at>statement_timestamp()-interval '2 days'
    on conflict do nothing;
  while checked<20 loop
    checked:=checked+1;
    select p.* into job from app_private.telegram_group_posts p join app_private.telegram_groups t on t.term_id=p.term_id and t.active
      where p.state='waiting' and p.run_at<=statement_timestamp() order by p.run_at,p.announcement_id limit 1 for update of p skip locked;
    if not found then return null; end if;
    select * into g from app_private.telegram_groups where term_id=job.term_id;
    select x.definition,x.version,w.archived_at is not null into d,v,gone from public.work_items w
      cross join lateral(select pv.definition,pv.version from public.presentation_versions pv where pv.control_id=w.id order by pv.version desc limit 1) x
      where w.id=job.announcement_id;
    -- Removed or expired before it was ever posted: leave it out.
    if job.message_id is null and (gone or (d->>'expiresAt')::timestamptz<=statement_timestamp()) then
      update app_private.telegram_group_posts set state='skipped',updated_at=statement_timestamp() where announcement_id=job.announcement_id;
      continue;
    end if;
    select m.display_name into author from public.presentation_versions pv join public.work_items w on w.id=pv.control_id
      join public.members m on m.auth_user_id=pv.actor_id and m.organization_id=w.organization_id
      where pv.control_id=job.announcement_id order by pv.version limit 1;
    update app_private.telegram_group_posts set state='sending',lease=gen_random_uuid(),lease_until=statement_timestamp()+interval '60 seconds',
      attempts=attempts+1,version=v,removed=gone,updated_at=statement_timestamp() where announcement_id=job.announcement_id returning * into job;
    return jsonb_build_object('id',job.announcement_id,'lease',job.lease,'chat',g.chat_id,'thread',g.thread_id,
      'title',d->>'title','body',d->>'body','confirm',(d->>'requiredAck')::boolean,'who',author,
      'message',job.message_id,'removed',gone);
  end loop;
  return null;
end $$;

drop function public.telegram_group(text,uuid,uuid,text,integer);
create function public.telegram_group(p_action text,p_id uuid default null,p_lease uuid default null,p_outcome text default null,p_delay integer default null,
  p_message bigint default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare job app_private.telegram_group_posts; outcome text; again boolean;
begin
  if p_action='prepare' then return app_private.telegram_group_next(); end if;
  if p_action is distinct from 'finish' or p_outcome is null or p_outcome not in ('sent','retry','relink','failed','uncertain')
    or (p_outcome='retry' and (p_delay is null or p_delay not between 1 and 3600)) or p_message<1 then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  select * into job from app_private.telegram_group_posts where announcement_id=p_id and state='sending' and lease=p_lease
    and lease_until>statement_timestamp() for update;
  if not found then return jsonb_build_object('recorded',false); end if;
  again:=p_outcome='retry' or (p_outcome='uncertain' and job.message_id is not null);
  outcome:=case when again then case when job.attempts>=4 then 'failed' else 'waiting' end
    when p_outcome='relink' then 'failed' else p_outcome end;
  update app_private.telegram_group_posts set state=outcome,lease=null,lease_until=null,updated_at=statement_timestamp(),
    message_id=coalesce(message_id,case when outcome='sent' then p_message end),
    run_at=case when outcome='waiting' then statement_timestamp()+greatest(coalesce(p_delay,30),30*2^(job.attempts-1))*interval '1 second' else run_at end
    where announcement_id=job.announcement_id;
  -- The bot was removed from the group: stop, so the posting form no longer promises it.
  if p_outcome='relink' then update app_private.telegram_groups set active=false where term_id=job.term_id; end if;
  return jsonb_build_object('recorded',true);
end $$;
revoke all on function public.telegram_group(text,uuid,uuid,text,integer,bigint) from public,anon,authenticated,service_role;
grant execute on function public.telegram_group(text,uuid,uuid,text,integer,bigint) to service_role;

update app_private.disposition_sources set structure_hash=app_private.disposition_structure(source_key)
  where source_key='app_private.telegram_group_posts';

commit;

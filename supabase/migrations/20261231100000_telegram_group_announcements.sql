-- Announcements for the whole core team are also posted in one Telegram group topic, once each.
-- Committee announcements never are. Which group it is lives only in telegram_groups, which is set by hand and
-- never committed. With no row, nothing is posted.
begin;

create table app_private.telegram_groups (
  term_id uuid primary key references public.terms(id),
  name text not null check(length(name) between 1 and 80),
  chat_id text not null check(chat_id ~ '^-100[0-9]{5,15}$'),
  thread_id integer check(thread_id > 0),
  active boolean not null default true,
  -- Announcements posted before this are left alone.
  since timestamptz not null default statement_timestamp()
);

create table app_private.telegram_group_posts (
  announcement_id uuid primary key references public.work_items(id),
  term_id uuid not null references app_private.telegram_groups(term_id),
  state text not null default 'waiting' check(state in ('waiting','sending','sent','skipped','failed','uncertain')),
  run_at timestamptz not null default statement_timestamp(),
  lease uuid,
  lease_until timestamptz,
  attempts integer not null default 0 check(attempts between 0 and 4),
  updated_at timestamptz not null default statement_timestamp(),
  check((state='sending')=(lease is not null) and (lease is null)=(lease_until is null))
);
create index telegram_group_posts_term on app_private.telegram_group_posts(term_id);
create index telegram_group_posts_open on app_private.telegram_group_posts(run_at) where state in ('waiting','sending');

do $$
declare relation text;
begin
  foreach relation in array array['telegram_groups','telegram_group_posts'] loop
    execute format('alter table app_private.%I enable row level security',relation);
    execute format('alter table app_private.%I force row level security',relation);
    execute format('revoke all on app_private.%I from public,anon,authenticated,service_role',relation);
  end loop;
end $$;

-- The next announcement to post. Same lease rules as the other Telegram jobs: a send that may have
-- happened is never repeated.
create function app_private.telegram_group_next() returns jsonb
language plpgsql security definer set search_path='' as $$
declare g app_private.telegram_groups; job app_private.telegram_group_posts; d jsonb; author text; checked integer:=0;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('telegram-group',0)) then return null; end if;
  update app_private.telegram_group_posts set state='uncertain',lease=null,lease_until=null,updated_at=statement_timestamp()
    where state='sending' and lease_until<=statement_timestamp();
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
    d:=null;
    -- Removed or expired since it was posted: leave it out.
    select v.definition into d from public.work_items w
      join lateral(select pv.definition from public.presentation_versions pv where pv.control_id=w.id order by pv.version desc limit 1) v on true
      where w.id=job.announcement_id and w.archived_at is null and (v.definition->>'expiresAt')::timestamptz>statement_timestamp();
    if d is null then
      update app_private.telegram_group_posts set state='skipped',updated_at=statement_timestamp() where announcement_id=job.announcement_id;
      continue;
    end if;
    select m.display_name into author from public.presentation_versions pv join public.work_items w on w.id=pv.control_id
      join public.members m on m.auth_user_id=pv.actor_id and m.organization_id=w.organization_id
      where pv.control_id=job.announcement_id order by pv.version limit 1;
    update app_private.telegram_group_posts set state='sending',lease=gen_random_uuid(),lease_until=statement_timestamp()+interval '60 seconds',
      attempts=attempts+1,updated_at=statement_timestamp() where announcement_id=job.announcement_id returning * into job;
    return jsonb_build_object('id',job.announcement_id,'lease',job.lease,'chat',g.chat_id,'thread',g.thread_id,
      'title',d->>'title','body',d->>'body','confirm',(d->>'requiredAck')::boolean,'who',author);
  end loop;
  return null;
end $$;

create function public.telegram_group(p_action text,p_id uuid default null,p_lease uuid default null,p_outcome text default null,p_delay integer default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare job app_private.telegram_group_posts; outcome text;
begin
  if p_action='prepare' then return app_private.telegram_group_next(); end if;
  if p_action is distinct from 'finish' or p_outcome is null or p_outcome not in ('sent','retry','relink','failed','uncertain')
    or (p_outcome='retry' and (p_delay is null or p_delay not between 1 and 3600)) then
    raise exception using errcode='22023',message='command_validation_failed'; end if;
  select * into job from app_private.telegram_group_posts where announcement_id=p_id and state='sending' and lease=p_lease
    and lease_until>statement_timestamp() for update;
  if not found then return jsonb_build_object('recorded',false); end if;
  outcome:=case when p_outcome='retry' then case when job.attempts>=4 then 'failed' else 'waiting' end
    when p_outcome='relink' then 'failed' else p_outcome end;
  update app_private.telegram_group_posts set state=outcome,lease=null,lease_until=null,updated_at=statement_timestamp(),
    run_at=case when outcome='waiting' then statement_timestamp()+greatest(p_delay,30*2^(job.attempts-1))*interval '1 second' else run_at end
    where announcement_id=job.announcement_id;
  -- The bot was removed from the group: stop, so the posting form no longer promises it.
  if p_outcome='relink' then update app_private.telegram_groups set active=false where term_id=job.term_id; end if;
  return jsonb_build_object('recorded',true);
end $$;

-- The form tells the person posting that the group gets it too.
alter function app_private.p46_read_read_announcement_publishing_options(uuid) rename to announcement_options_before_group;
create function app_private.p46_read_read_announcement_publishing_options(p_term_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select o||jsonb_build_object('targets',(select coalesce(jsonb_agg(case when t->>'kind'='term' and g.name is not null
      then t||jsonb_build_object('telegram',g.name) else t end order by n),'[]')
    from jsonb_array_elements(o->'targets') with ordinality x(t,n)
    left join app_private.telegram_groups g on g.term_id=p_term_id and g.active))
  from app_private.announcement_options_before_group(p_term_id) o
$$;

revoke all on function app_private.telegram_group_next(),public.telegram_group(text,uuid,uuid,text,integer),
  app_private.p46_read_read_announcement_publishing_options(uuid),app_private.announcement_options_before_group(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.telegram_group(text,uuid,uuid,text,integer) to service_role;

insert into app_private.disposition_sources(source_key,category,scope_kind,key_columns,query_sql,structure_hash,preserve)
select 'app_private.'||source,'operational','term',array[key],
  format('select app_private.disposition_key(%L,array[x.%I::text]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',null::uuid,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.%I x where x.term_id=$1',
    'app_private.'||source,key,source),
  app_private.disposition_structure('app_private.'||source),false
from (values ('telegram_groups','term_id'),('telegram_group_posts','announcement_id')) s(source,key);

commit;

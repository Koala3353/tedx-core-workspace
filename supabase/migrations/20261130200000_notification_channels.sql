-- Telegram one-tap connect, Telegram test messages, the bot's public username, and a delivery health
-- view for admins.
--
-- 1. One-tap connect. The member presses "Connect Telegram" in the workspace (telegram_link 'start'
--    stores the SHA-256 of a one-time code, valid 8 minutes), opens https://t.me/<bot>?start=<code>
--    and presses Start. The telegram-webhook function calls public.telegram_connect with the code's
--    hash, which links the chat straight away. The earlier two-step flow (the bot sent a second code to
--    type back into the workspace) still works through telegram_stage/telegram_link 'confirm', but the
--    webhook no longer uses it.
-- 2. The connected account's label (@username or first name) is kept so Settings can say
--    "Connected as @name". It is cleared whenever the chat is cleared.
-- 3. The bot username comes from Telegram's getMe, recorded by dispatch-telegram on each run, so the
--    app needs no build-time setting once the token is set.
-- 4. "Send a test message" queues a test that dispatch-telegram sends right away (same capability
--    pattern as device push tests).
-- 5. public.read_delivery_problems lists email, Telegram and device delivery problems for admins with
--    a reason code, plus setup checks (email relay and Telegram sender last seen).
begin;

-- 2. Connected account label.
alter table app_private.telegram_links add column chat_label text
  check(chat_label is null or (length(chat_label) between 1 and 64 and chat_label !~ '[[:cntrl:]]'));
update app_private.disposition_sources set structure_hash=app_private.disposition_structure(source_key)
  where source_key='app_private.telegram_links';

create function app_private.telegram_links_clear_label() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.chat_hash is null then new.chat_label:=null; end if;
  return new;
end;
$$;
create trigger telegram_links_clear_label before insert or update on app_private.telegram_links
  for each row execute function app_private.telegram_links_clear_label();

-- 3. Bot identity (one row).
create table app_private.telegram_bot (
  singleton boolean primary key default true check(singleton),
  username text not null check(username ~ '^[A-Za-z][A-Za-z0-9_]{1,28}[Bb][Oo][Tt]$'),
  checked_at timestamptz not null default statement_timestamp()
);

-- 4. Test messages.
create table app_private.telegram_tests (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references app_private.telegram_links(membership_id),
  generation uuid not null,
  state text not null default 'waiting' check(state in ('waiting','sending','sent','skipped','relink','failed','uncertain')),
  run_at timestamptz not null default statement_timestamp(),
  lease uuid,
  lease_until timestamptz,
  attempts integer not null default 0 check(attempts between 0 and 4),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  check((state='sending')=(lease is not null) and (lease is null)=(lease_until is null))
);
create index telegram_tests_ready on app_private.telegram_tests(run_at,id) where state='waiting';
create index telegram_tests_in_flight on app_private.telegram_tests(lease_until,id) where state='sending';
create index telegram_tests_member on app_private.telegram_tests(membership_id,created_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['telegram_bot','telegram_tests'] loop
    execute format('alter table app_private.%I enable row level security',relation);
    execute format('alter table app_private.%I force row level security',relation);
    execute format('revoke all on app_private.%I from public,anon,authenticated,service_role',relation);
  end loop;
end $$;

-- Service role: dispatch-telegram records the bot's username from getMe on every run. checked_at
-- doubles as the "Telegram sender last ran" signal in the delivery health view.
create function public.telegram_bot_seen(p_username text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_username is null or p_username !~ '^[A-Za-z][A-Za-z0-9_]{1,28}[Bb][Oo][Tt]$' then return false; end if;
  insert into app_private.telegram_bot(singleton,username,checked_at) values(true,p_username,statement_timestamp())
    on conflict(singleton) do update set username=excluded.username,checked_at=excluded.checked_at;
  return true;
end;
$$;

-- Public: the bot username is public on Telegram anyway. Null until a bot has been set up and run once.
create function public.telegram_bot_name() returns text
language sql stable security definer set search_path='' as $$
  select username from app_private.telegram_bot where singleton;
$$;

-- Same contract as before plus bot (username or null), name (connected account label) and test
-- (state of the caller's latest test message in the last 10 minutes).
create or replace function public.telegram_status(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare member public.term_memberships; link app_private.telegram_links; attempt app_private.telegram_attempts; latest text;
  bot text; test text;
begin
  member:=app_private.request_actor(p_term_id,false);
  if app_private.disposition_replay_required(p_term_id) then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  select * into link from app_private.telegram_links where membership_id=member.id and subject_id=auth.uid();
  select * into attempt from app_private.telegram_attempts where membership_id=member.id and subject_id=auth.uid();
  select case when state='sending' and lease_until<=statement_timestamp() then 'uncertain'
    when state='waiting' and attempts>0 then 'retry' when state in ('failed','uncertain') then state end
    into latest from app_private.telegram_jobs
    where membership_id=member.id and generation=link.generation order by updated_at desc,id limit 1;
  select username into bot from app_private.telegram_bot where singleton;
  select state into test from app_private.telegram_tests
    where membership_id=member.id and generation=link.generation and created_at>statement_timestamp()-interval '10 minutes'
    order by created_at desc,id limit 1;
  return jsonb_build_object('state',coalesce(link.state,'unlinked'),
    'attempt',case when attempt.expires_at<=statement_timestamp() then 'expired'
      when attempt.confirm_hash is not null then 'confirm' when attempt.start_hash is not null then 'start' end,
    'issue',latest,'bot',bot,'name',case when link.state='linked' then link.chat_label end,'test',test);
end;
$$;

-- 1. Service role, called by telegram-webhook for "/start <code>". Links the chat to the member who
-- started the attempt. Results: linked, expired (unknown, used or old code, or the member lost access),
-- taken (this chat is already linked to someone else), invalid.
create function public.telegram_connect(p_start_hash text,p_chat_hash text,p_sealed_chat text,p_label text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare attempt app_private.telegram_attempts; v_label text;
begin
  if p_start_hash is null or p_start_hash !~ '^[a-f0-9]{64}$' or p_chat_hash is null or p_chat_hash !~ '^[a-f0-9]{64}$'
    or p_sealed_chat is null or p_sealed_chat !~ '^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{23,120}$' then
    return jsonb_build_object('result','invalid');
  end if;
  v_label:=left(nullif(btrim(regexp_replace(coalesce(p_label,''),'[[:cntrl:]]+',' ','g')),''),64);
  select * into attempt from app_private.telegram_attempts where start_hash=p_start_hash;
  if not found then return jsonb_build_object('result','expired'); end if;
  -- Same lock order as public.telegram_link: member first, then chat.
  perform pg_advisory_xact_lock(hashtextextended('telegram:'||attempt.membership_id,0));
  perform pg_advisory_xact_lock(hashtextextended('telegram-chat:'||p_chat_hash,0));
  select * into attempt from app_private.telegram_attempts where start_hash=p_start_hash for update;
  if not found or attempt.expires_at<=statement_timestamp() or attempt.confirm_hash is not null
    or not app_private.telegram_member_live(attempt.membership_id,attempt.subject_id) then
    return jsonb_build_object('result','expired');
  end if;
  if exists(select 1 from app_private.telegram_links l where l.chat_hash=p_chat_hash and l.membership_id<>attempt.membership_id) then
    return jsonb_build_object('result','taken');
  end if;
  insert into app_private.telegram_links(membership_id,subject_id,state,chat_hash,sealed_chat,chat_label)
    values(attempt.membership_id,attempt.subject_id,'linked',p_chat_hash,p_sealed_chat,v_label)
    on conflict(membership_id) do update set state='linked',generation=gen_random_uuid(),linked_at=statement_timestamp(),
      chat_hash=excluded.chat_hash,sealed_chat=excluded.sealed_chat,chat_label=excluded.chat_label;
  delete from app_private.telegram_attempts where membership_id=attempt.membership_id;
  return jsonb_build_object('result','linked');
end;
$$;

-- 4. Member: queue one test message to the caller's own linked chat. Once a minute at most.
create function public.telegram_send_test(p_term_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare member public.term_memberships; link app_private.telegram_links; test app_private.telegram_tests;
begin
  member:=app_private.request_actor(p_term_id,false);
  if not app_private.telegram_member_live(member.id,auth.uid()) then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('telegram:'||member.id,0));
  select * into link from app_private.telegram_links where membership_id=member.id and subject_id=auth.uid() and state='linked';
  if not found then raise exception using errcode='55000',message='command_telegram_not_linked'; end if;
  if exists(select 1 from app_private.telegram_tests where membership_id=member.id
    and created_at>statement_timestamp()-interval '1 minute') then
    raise exception using errcode='22023',message='command_quota_limit';
  end if;
  insert into app_private.telegram_tests(membership_id,generation) values(member.id,link.generation) returning * into test;
  return jsonb_build_object('testId',test.id);
end;
$$;

-- Service role: lease and finish test messages. prepare with p_test_id leases only that test (the
-- app asks for its own test right away); without it, the oldest waiting test from the last hour.
create function public.telegram_test(p_action text,p_test_id uuid default null,p_id uuid default null,p_lease uuid default null,
  p_outcome text default null,p_delay integer default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare test app_private.telegram_tests; link app_private.telegram_links; outcome text;
begin
  if p_action='finish' then
    if p_outcome is null or p_outcome not in ('sent','retry','relink','failed','uncertain')
      or (p_outcome='retry' and (p_delay is null or p_delay not between 1 and 3600)) then
      raise exception using errcode='22023',message='command_validation_failed';
    end if;
    select * into test from app_private.telegram_tests where id=p_id and state='sending'
      and lease=p_lease and lease_until>statement_timestamp() for update;
    if not found then return jsonb_build_object('recorded',false); end if;
    outcome:=case when p_outcome='retry' then case when test.attempts>=3 then 'failed' else 'waiting' end else p_outcome end;
    update app_private.telegram_tests set state=outcome,lease=null,lease_until=null,updated_at=statement_timestamp(),
      run_at=case when outcome='waiting' then statement_timestamp()+p_delay*interval '1 second' else run_at end
      where id=test.id;
    if outcome='relink' then
      update app_private.telegram_links set state='relink',generation=gen_random_uuid(),chat_hash=null,sealed_chat=null
        where membership_id=test.membership_id and generation=test.generation;
    end if;
    return jsonb_build_object('recorded',true);
  end if;
  if p_action is distinct from 'prepare' then raise exception using errcode='22023',message='command_validation_failed'; end if;
  update app_private.telegram_tests set state='uncertain',lease=null,lease_until=null,updated_at=statement_timestamp()
    where id in(select id from app_private.telegram_tests where state='sending' and lease_until<=statement_timestamp()
      order by lease_until limit 24 for update skip locked);
  select * into test from app_private.telegram_tests where state='waiting' and run_at<=statement_timestamp()
    and created_at>statement_timestamp()-interval '1 hour' and (p_test_id is null or id=p_test_id)
    order by run_at,id limit 1 for update skip locked;
  if not found then return null; end if;
  select * into link from app_private.telegram_links where membership_id=test.membership_id for share;
  if link.state is distinct from 'linked' or link.generation is distinct from test.generation
    or not app_private.telegram_member_live(link.membership_id,link.subject_id) then
    update app_private.telegram_tests set state='skipped',updated_at=statement_timestamp() where id=test.id;
    return jsonb_build_object('skipped',true);
  end if;
  update app_private.telegram_tests set state='sending',lease=gen_random_uuid(),lease_until=statement_timestamp()+interval '60 seconds',
    attempts=attempts+1,updated_at=statement_timestamp() where id=test.id returning * into test;
  return jsonb_build_object('id',test.id,'lease',test.lease,'chatHash',link.chat_hash,'sealedChat',link.sealed_chat);
end;
$$;

-- 5. Admin delivery health. Problems from the last 7 days grouped by channel and reason, with up to five
-- names per group so an admin knows whom to ask. No message content. Reason codes (the app shows the
-- plain-English text):
--   email_bounced, email_failed, email_unconfirmed, email_retrying,
--   telegram_blocked, telegram_failed, telegram_unconfirmed, telegram_retrying,
--   device_failed, device_retrying
-- Setup codes: email_not_set_up, email_paused_quota, email_relay_failed, email_not_running,
--   telegram_not_set_up, telegram_not_running
create function public.read_delivery_problems(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare since timestamptz:=statement_timestamp()-interval '7 days'; a app_private.email_sender_approvals;
  bot app_private.telegram_bot; items jsonb; setup jsonb:='[]'::jsonb;
begin
  if not public.has_capability(p_term_id,'admin.configure') then
    raise exception using errcode='42501',message='command_permission_denied';
  end if;
  with problems as (
    select 'email'::text channel,
      case j.state when 'bounced' then 'email_bounced' when 'failed' then 'email_failed'
        when 'uncertain' then 'email_unconfirmed' else 'email_retrying' end reason,
      j.membership_id,j.changed_at at_time
    from app_private.email_digest_jobs j
    where j.term_id=p_term_id and j.changed_at>since
      and (j.state in ('bounced','failed','uncertain') or (j.state='waiting' and j.attempts>0))
    union all
    select 'telegram',
      case t.state when 'relink' then 'telegram_blocked' when 'failed' then 'telegram_failed'
        when 'uncertain' then 'telegram_unconfirmed' else 'telegram_retrying' end,
      t.membership_id,t.updated_at
    from (select x.membership_id,x.state,x.attempts,x.updated_at from app_private.telegram_jobs x
          union all select y.membership_id,y.state,y.attempts,y.updated_at from app_private.telegram_daily_jobs y
          union all select z.membership_id,z.state,z.attempts,z.updated_at from app_private.telegram_tests z) t
      join public.term_memberships tm on tm.id=t.membership_id and tm.term_id=p_term_id
    where t.updated_at>since and (t.state in ('relink','failed','uncertain') or (t.state='waiting' and t.attempts>0))
    union all
    select 'device',case when d.state='failed' then 'device_failed' else 'device_retrying' end,d.membership_id,d.updated_at
    from app_private.push_deliveries d
      join public.term_memberships tm on tm.id=d.membership_id and tm.term_id=p_term_id
    where d.updated_at>since and (d.state='failed' or (d.state='waiting' and d.attempts>0))
  ), grouped as (
    select p.channel,p.reason,count(*)::integer total,count(distinct p.membership_id)::integer people,max(p.at_time) last_at,
      (array_agg(distinct m.display_name))[1:5] names
    from problems p join public.term_memberships tm on tm.id=p.membership_id join public.members m on m.id=tm.member_id
    group by p.channel,p.reason
  )
  select coalesce(jsonb_agg(jsonb_build_object('channel',g.channel,'reason',g.reason,'count',g.total,'people',g.people,
      'names',to_jsonb(g.names),'lastAt',g.last_at) order by g.last_at desc,g.channel,g.reason),'[]'::jsonb)
    into items from grouped g;

  select * into a from app_private.email_sender_approvals where term_id=p_term_id;
  if not found or not app_private.email_approval_live(a,statement_timestamp()) then
    setup:=setup||jsonb_build_array(jsonb_build_object('channel','email','code','email_not_set_up','at',null));
  elsif app_private.email_quota_blocked(a,statement_timestamp()) then
    setup:=setup||jsonb_build_array(jsonb_build_object('channel','email','code','email_paused_quota','at',a.quota_blocked_at));
  elsif a.domain_checked_at is null then
    setup:=setup||jsonb_build_array(jsonb_build_object('channel','email','code','email_relay_failed','at',null));
  elsif a.domain_checked_at<statement_timestamp()-interval '1 hour' then
    setup:=setup||jsonb_build_array(jsonb_build_object('channel','email','code','email_not_running','at',a.domain_checked_at));
  end if;
  select * into bot from app_private.telegram_bot where singleton;
  if not found then
    setup:=setup||jsonb_build_array(jsonb_build_object('channel','telegram','code','telegram_not_set_up','at',null));
  elsif bot.checked_at<statement_timestamp()-interval '1 hour' then
    setup:=setup||jsonb_build_array(jsonb_build_object('channel','telegram','code','telegram_not_running','at',bot.checked_at));
  end if;
  return jsonb_build_object('items',items,'setup',setup);
end;
$$;

revoke all on function app_private.telegram_links_clear_label(),public.telegram_bot_seen(text),public.telegram_bot_name(),
  public.telegram_connect(text,text,text,text),public.telegram_send_test(uuid),
  public.telegram_test(text,uuid,uuid,uuid,text,integer),public.read_delivery_problems(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.telegram_bot_name() to anon,authenticated;
grant execute on function public.telegram_send_test(uuid),public.read_delivery_problems(uuid) to authenticated;
grant execute on function public.telegram_bot_seen(text),public.telegram_connect(text,text,text,text),
  public.telegram_test(text,uuid,uuid,uuid,text,integer) to service_role;

insert into app_private.disposition_sources(source_key,category,scope_kind,key_columns,query_sql,structure_hash,preserve)
values('app_private.telegram_bot','operational','shared',array['singleton'],null,
  app_private.disposition_structure('app_private.telegram_bot'),false);
insert into app_private.disposition_sources(source_key,category,scope_kind,key_columns,query_sql,structure_hash,preserve)
select 'app_private.telegram_tests','security','term',array['id'],
  format('select app_private.disposition_key(%L,array[x.id::text]) target_hash,
    %L category,null::uuid root_id,app_private.retention_is_held($1,%L,null::uuid,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.telegram_tests x
    join public.term_memberships m on m.id=x.membership_id where m.term_id=$1',
    'app_private.telegram_tests','security','security'),
  app_private.disposition_structure('app_private.telegram_tests'),false;

commit;

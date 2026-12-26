-- Developer portal statistics and health, and unread marks on reports (round 14).
--
-- Three read-only functions. No table changes, and every existing function keeps its contract.
--
--   public.read_developer_insights(term)  developers only (42501 for everyone else, through developer_actor).
--       Tickets in and closed per week, median time to the first reply and to close, tickets by area, how long
--       tickets have waited, errors per day with the top causes, people active per day, and notification delivery
--       per channel.
--   public.read_developer_health(term)    developers only. Scheduled jobs with their last run, database size and
--       connections, the largest tables and the slowest calls. Each part is read on its own, and a part this
--       database cannot answer comes back null, so one missing extension never hides the rest.
--   public.read_my_report_updates(term)   any core member, about themselves only: for each of their own reports the
--       latest status note and whether something new has not been opened, plus the ids of their own unread
--       notifications about reports, which the page passes to the existing set_notifications_read.
--
-- Counts only: no names, addresses or message texts leave the first two functions. Days and weeks are Manila days
-- and weeks (Monday first).
begin;

create function public.read_developer_insights(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; now_at timestamptz := statement_timestamp();
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
  this_week date := date_trunc('week', statement_timestamp() at time zone 'Asia/Manila')::date;
  month_ago timestamptz := ((statement_timestamp() at time zone 'Asia/Manila')::date - 27)::timestamp at time zone 'Asia/Manila';
  yesterday timestamptz := ((statement_timestamp() at time zone 'Asia/Manila')::date - 1)::timestamp at time zone 'Asia/Manila';
  tickets jsonb; errors jsonb; activity jsonb; delivery jsonb;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;

  with t as materialized (
    select r.id, r.area, r.status, r.requester_id, r.created_at, app_private.feature_request_is_developer(r.requester_id) as own
    from app_private.feature_requests r where r.term_id = p_term_id and r.organization_id = actor.organization_id
  ), closings as (
    select e.request_id, e.created_at from app_private.feature_request_events e join t on t.id = e.request_id
    where e.to_status in ('done', 'declined') and coalesce(e.from_status, 'new') not in ('done', 'declined')
  ), developer_words as (
    select c.request_id, c.created_at from app_private.feature_request_comments c join t on t.id = c.request_id
    where not c.internal and app_private.feature_request_is_developer(c.author_id)
    union all
    select e.request_id, e.created_at from app_private.feature_request_events e join t on t.id = e.request_id
    where e.from_status is not null and app_private.feature_request_is_developer(e.changed_by)
  ), first_words as (
    select extract(epoch from min(w.created_at) - t.created_at) / 3600 as hours
    from t join developer_words w on w.request_id = t.id
    where not t.own and t.created_at > now_at - interval '90 days' group by t.id, t.created_at
  ), closed as (
    select extract(epoch from max(c.created_at) - t.created_at) / 3600 as hours
    from t join closings c on c.request_id = t.id
    where t.status in ('done', 'declined') and t.created_at > now_at - interval '90 days' group by t.id, t.created_at
  ), last_words as (
    select distinct on (c.request_id) c.request_id, c.created_at, app_private.feature_request_is_developer(c.author_id) as developer
    from app_private.feature_request_comments c join t on t.id = c.request_id
    where not c.internal order by c.request_id, c.created_at desc, c.id desc
  ), waiting as (
    select t.id, case when l.developer = false then l.created_at else t.created_at end as since
    from t left join last_words l on l.request_id = t.id
    where t.status not in ('done', 'declined') and (t.status = 'new' or l.developer = false)
  )
  select jsonb_build_object(
    'weeks', (select jsonb_agg(jsonb_build_object('week', w.day,
        'in', (select count(*) from t where date_trunc('week', t.created_at at time zone 'Asia/Manila')::date = w.day),
        'closed', (select count(*) from closings c where date_trunc('week', c.created_at at time zone 'Asia/Manila')::date = w.day)) order by w.day)
      from (select this_week - 7 * g as day from generate_series(0, 7) g) w),
    'firstReplyHours', (select round((percentile_cont(0.5) within group (order by hours))::numeric, 1) from first_words),
    'firstReplyCount', (select count(*) from first_words),
    'closeHours', (select round((percentile_cont(0.5) within group (order by hours))::numeric, 1) from closed),
    'closeCount', (select count(*) from closed),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('area', a.area, 'open', a.open, 'closed', a.closed) order by a.open + a.closed desc, a.area)
      from (select coalesce(t.area, '') as area, count(*) filter (where t.status not in ('done', 'declined')) as open,
          count(*) filter (where t.status in ('done', 'declined')) as closed from t group by 1 order by count(*) desc, 1 limit 8) a), '[]'::jsonb),
    'waiting', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'since', w.since) order by w.since, w.id) from waiting w), '[]'::jsonb))
  into tickets;

  -- Hour counters are kept 8 days, so the daily chart covers the last 8 days.
  with h as materialized (
    select (x.hour at time zone 'Asia/Manila')::date as day, x.fingerprint, x.auth_user_id, x.hits
    from app_private.client_error_hits x where x.hour > now_at - interval '9 days'
  )
  select jsonb_build_object(
    'newSinceYesterday', (select count(*) from app_private.client_errors e
      where app_private.client_error_status(e) <> 'fixed' and (e.first_seen >= yesterday or (e.resolved_at is not null and e.last_seen >= yesterday))),
    'people', (select count(distinct h.auth_user_id) from h where h.day > today - 7),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day,
        'hits', coalesce((select sum(h.hits) from h where h.day = d.day), 0),
        'people', (select count(distinct h.auth_user_id) from h where h.day = d.day)) order by d.day)
      from (select today - g as day from generate_series(0, 7) g) d),
    'top', coalesce((select jsonb_agg(jsonb_build_object('fingerprint', x.fingerprint, 'message', x.message, 'route', x.route, 'hits', x.hits,
        'people', (select count(distinct h.auth_user_id) from h where h.fingerprint = x.fingerprint)) order by x.hits desc, x.fingerprint)
      from (select * from app_private.client_errors e where app_private.client_error_status(e) <> 'fixed'
        order by e.hits desc, e.fingerprint limit 6) x), '[]'::jsonb))
  into errors;

  -- A person counts once a day when the workspace loads anything that is logged for them.
  with a as materialized (
    select distinct (x.occurred_at at time zone 'Asia/Manila')::date as day, x.actor_id
    from public.restricted_access_events x where x.term_id = p_term_id and x.occurred_at >= month_ago and x.actor_id is not null
  )
  select jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'people', (select count(*) from a where a.day = d.day)) order by d.day)
      from (select today - g as day from generate_series(0, 27) g) d),
    'people', (select count(distinct a.actor_id) from a),
    'peopleThisWeek', (select count(distinct a.actor_id) from a where a.day > today - 7))
  into activity;

  with sends as (
    select 'email' as channel, j.state from app_private.email_digest_jobs j where j.term_id = p_term_id and j.changed_at >= month_ago
    union all
    select 'device', d.state from app_private.push_deliveries d join public.term_memberships tm on tm.id = d.membership_id
      where tm.term_id = p_term_id and d.updated_at >= month_ago
    union all
    select 'telegram', j.state from (select membership_id, state, updated_at from app_private.telegram_jobs
        union all select membership_id, state, updated_at from app_private.telegram_daily_jobs) j
      join public.term_memberships tm on tm.id = j.membership_id where tm.term_id = p_term_id and j.updated_at >= month_ago
  )
  select jsonb_agg(jsonb_build_object('channel', c.channel,
      'sent', (select count(*) from sends s where s.channel = c.channel and s.state in ('sent', 'accepted', 'delivered')),
      'failed', (select count(*) from sends s where s.channel = c.channel and s.state in ('failed', 'bounced', 'relink', 'uncertain', 'gone')),
      'waiting', (select count(*) from sends s where s.channel = c.channel and s.state in ('waiting', 'sending')),
      'skipped', (select count(*) from sends s where s.channel = c.channel and s.state = 'skipped')) order by c.place)
  into delivery from (values ('email', 1), ('device', 2), ('telegram', 3)) c(channel, place);

  return jsonb_build_object('at', now_at, 'tickets', tickets, 'errors', errors, 'activity', activity, 'delivery', delivery);
end;
$$;

create function public.read_developer_health(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; now_at timestamptz := statement_timestamp();
  scheduled jsonb; workers jsonb; db jsonb; tables jsonb; slow jsonb; slow_since timestamptz;
begin
  actor := app_private.developer_actor(p_term_id);
  if actor.id is null then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;

  -- Jobs inside the database (pg_cron). The newest 400 runs are enough for a day of every job.
  begin
    with runs as materialized (
      select d.jobid, d.status, d.start_time, d.end_time, d.runid from cron.job_run_details d order by d.runid desc limit 400
    )
    select jsonb_agg(jsonb_build_object('name', coalesce(j.jobname, 'job ' || j.jobid), 'schedule', j.schedule, 'active', j.active,
        'lastRun', l.start_time, 'status', l.status, 'ms', round(extract(epoch from l.end_time - l.start_time) * 1000),
        'runsToday', (select count(*) from runs r where r.jobid = j.jobid and r.start_time > now_at - interval '24 hours'),
        'failedToday', (select count(*) from runs r where r.jobid = j.jobid and r.status = 'failed' and r.start_time > now_at - interval '24 hours'))
        order by j.jobname, j.jobid)
      into scheduled
      from cron.job j left join lateral (select r.* from runs r where r.jobid = j.jobid order by r.runid desc limit 1) l on true;
  exception when others then scheduled := null; end;

  -- Workers started from outside leave a time stamp each time they check in.
  begin
    select jsonb_build_array(
      jsonb_build_object('key', 'email', 'lastRun', (select max(a.domain_checked_at) from app_private.email_sender_approvals a where a.term_id = p_term_id)),
      jsonb_build_object('key', 'telegram', 'lastRun', (select max(b.checked_at) from app_private.telegram_bot b)),
      jsonb_build_object('key', 'report', 'lastRun', (select max(n.seen_at) from app_private.ops_report_nonces n)))
    into workers;
  exception when others then workers := null; end;

  begin
    select jsonb_build_object('bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'connections', (select count(*) from pg_catalog.pg_stat_activity a where a.datname = pg_catalog.current_database()),
      'maxConnections', pg_catalog.current_setting('max_connections')::integer,
      'cacheHit', (select round(100.0 * s.blks_hit / nullif(s.blks_hit + s.blks_read, 0), 1) from pg_catalog.pg_stat_database s
        where s.datname = pg_catalog.current_database()))
    into db;
  exception when others then db := null; end;

  begin
    select jsonb_agg(jsonb_build_object('table', x.relname, 'bytes', x.bytes, 'rows', x.rows) order by x.bytes desc, x.relname) into tables
    from (select c.relname, pg_catalog.pg_total_relation_size(c.oid) as bytes, greatest(c.reltuples, 0)::bigint as rows
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('public', 'app_private') order by 2 desc limit 6) x;
  exception when others then tables := null; end;

  -- The slowest calls the app makes, by name only (never the query text or its values).
  begin
    select jsonb_agg(jsonb_build_object('name', x.name, 'calls', x.calls, 'meanMs', x.mean, 'maxMs', x.worst) order by x.mean desc, x.name) into slow
    from (select s.name, sum(s.calls)::bigint as calls, round((sum(s.total) / sum(s.calls))::numeric) as mean, round(max(s.worst)::numeric) as worst
      from (select substring(q.query from 'LATERAL \(SELECT "public"\."([a-z0-9_]+)"\(') as name, q.calls, q.total_exec_time as total, q.max_exec_time as worst
        from extensions.pg_stat_statements q where q.query like 'WITH pgrst_source AS%') s
      where s.name is not null group by s.name having sum(s.calls) >= 20 order by sum(s.total) / sum(s.calls) desc limit 8) x;
    select i.stats_reset into slow_since from extensions.pg_stat_statements_info i;
  exception when others then slow := null; slow_since := null; end;

  return jsonb_build_object('at', now_at, 'scheduled', scheduled, 'workers', workers, 'database', db, 'tables', tables,
    'slow', slow, 'slowSince', slow_since);
end;
$$;

create function public.read_my_report_updates(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships;
begin
  actor := app_private.request_actor(p_term_id, false);
  return jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id,
        'note', (select e.note from app_private.feature_request_events e where e.request_id = r.id and e.to_status = r.status
          order by e.created_at desc, e.id desc limit 1)) order by r.id)
      from app_private.feature_requests r where r.term_id = p_term_id and r.requester_id = actor.id), '[]'::jsonb),
    -- The caller's own notifications about reports they have not opened.
    'unread', coalesce((select jsonb_agg(jsonb_build_object('id', u.target_id, 'notifications', u.ids) order by u.target_id)
      from (select n.target_id, jsonb_agg(n.id order by n.id) as ids from public.notifications n
        where n.recipient_id = actor.id and n.read_at is null and n.target_kind = 'portal'
          and n.kind in ('feature.reply', 'feature.status', 'developer.report', 'developer.message', 'developer.reply')
        group by n.target_id) u), '[]'::jsonb));
end;
$$;

revoke all on function public.read_developer_insights(uuid), public.read_developer_health(uuid), public.read_my_report_updates(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.read_developer_insights(uuid), public.read_developer_health(uuid), public.read_my_report_updates(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

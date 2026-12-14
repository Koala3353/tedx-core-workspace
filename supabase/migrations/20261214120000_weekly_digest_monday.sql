-- Weekly digest moves from Sunday 8 PM to Monday 8 AM Manila (request 3a8738f7).
CREATE OR REPLACE FUNCTION app_private.email_enqueue_weekly(p_term_id uuid, p_now timestamp with time zone, p_limit integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
declare a app_private.email_sender_approvals; local_at timestamp:=p_now at time zone 'Asia/Manila'; day date; candidate record;
  added integer; n integer:=0; week_key text;
begin
  if p_term_id is null or p_now is null or not isfinite(p_now) or p_limit is null or p_limit<1 or p_limit>100 then
    raise exception using errcode='22023',message='command_validation_failed';
  end if;
  -- Sent Monday 08:00-09:00 Manila. The content covers the week starting today, so it is built from the day before
  -- (the content function counts p_day+1 .. p_day+7).
  if extract(isodow from local_at::date)<>1 or local_at::time<time '08:00' or local_at::time>=time '09:00' then return 0; end if;
  day:=local_at::date-1;
  select * into a from app_private.email_sender_approvals where term_id=p_term_id;
  if not found or not app_private.email_approval_live(a,p_now) or app_private.email_quota_blocked(a,p_now) then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('email-reminders:'||p_term_id,0));
  week_key:='weekly:'||to_char(day+1,'IYYY-"W"IW');
  for candidate in
    select pr.membership_id,pr.generation,pr.email_hash from app_private.email_digest_preferences pr
      join public.term_memberships tm on tm.id=pr.membership_id
    where tm.term_id=p_term_id and pr.opted_at is not null and pr.email_hash is not null and pr.email_hash is distinct from pr.bounced_hash
      and pr.email_hash=encode(sha256(convert_to(app_private.email_current_school_address(pr.membership_id),'UTF8')),'hex')
      and not exists(select 1 from public.notification_preferences np where np.membership_id=pr.membership_id and np.mode='mute')
      and not exists(select 1 from app_private.email_digest_jobs j where j.membership_id=pr.membership_id and j.reminder_key=week_key)
    order by pr.membership_id
  loop
    exit when n>=p_limit;
    if app_private.email_reminder_content_v2('weekly_digest','{}'::jsonb,candidate.membership_id,p_term_id,day,p_now) is null then
      continue;
    end if;
    insert into app_private.email_digest_jobs(term_id,membership_id,generation,email_hash,digest_day,next_at,kind,reminder_key,payload)
      values(p_term_id,candidate.membership_id,candidate.generation,candidate.email_hash,day,p_now,'weekly_digest',week_key,'{}'::jsonb)
      on conflict(membership_id,reminder_key) do nothing;
    get diagnostics added=row_count;
    n:=n+added;
  end loop;
  return n;
end;
$function$;

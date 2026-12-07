-- Ask TEDx (owner request, 2026-12-07): workspace members ask TEDxAssist, an outside AI by Composium.ai,
-- through the tedx-assist edge function. This only counts questions so each person gets at most 20 an
-- hour. No question or answer text is stored anywhere in the workspace.
--
-- tedx_assist_take_question() is called by the edge function with the caller's own session. It checks
-- the caller opens a workspace as a member (guests cannot ask) and takes one question from this hour's
-- allowance. It returns {"allowed":true,"remaining":n} or {"allowed":false,"retryAfter":seconds}.
-- Calling it directly only uses up the caller's own allowance.

create table if not exists public.tedx_assist_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  hour_start timestamptz not null,
  questions integer not null default 0 check (questions >= 0),
  primary key (user_id, hour_start)
);

alter table public.tedx_assist_usage enable row level security;
-- No policies: only the security definer function below reads or writes it.
revoke all on table public.tedx_assist_usage from anon, authenticated;

create or replace function public.tedx_assist_take_question()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  hourly_limit constant integer := 20;
  uid uuid := auth.uid();
  ctx jsonb;
  bucket timestamptz := date_trunc('hour', now());
  used integer;
begin
  if uid is null then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;
  ctx := public.resolve_auth_context();
  if ctx->>'state' is distinct from 'authorized' or ctx->>'audience' = 'guest' then
    raise exception using errcode = '42501', message = 'command_permission_denied';
  end if;

  insert into public.tedx_assist_usage as u (user_id, hour_start, questions)
  values (uid, bucket, 1)
  on conflict (user_id, hour_start) do update set questions = u.questions + 1
    where u.questions < hourly_limit
  returning u.questions into used;

  if used is null then
    return jsonb_build_object('allowed', false,
      'retryAfter', greatest(1, ceil(extract(epoch from (bucket + interval '1 hour' - now()))))::integer);
  end if;

  -- Keep only the last day of counters for this person.
  delete from public.tedx_assist_usage where user_id = uid and hour_start < now() - interval '1 day';
  return jsonb_build_object('allowed', true, 'remaining', hourly_limit - used);
end;
$$;

revoke all on function public.tedx_assist_take_question() from public, anon;
grant execute on function public.tedx_assist_take_question() to authenticated;

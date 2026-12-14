-- Stale-version and conflict errors used SQLSTATE 40001 (serialization_failure). PostgREST retries a
-- transaction that fails with 40001, and a function that always raises it is retried without end: two
-- stale saves on 2026-12-14 looped inside the API for 9 hours (~500 calls a second) and set off the
-- high-CPU warning. Raise them as PT409 instead: PostgREST answers HTTP 409 at once and never retries.
-- The app and the edge functions read PT409 the same way they read 40001.
-- Do not raise 40001 (or 40P01) from a function again.
do $$
declare f record; def text; changed int := 0;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app_private') and p.prokind = 'f' and p.prosrc ~* 'errcode\s*=\s*''40001'''
  loop
    def := regexp_replace(pg_get_functiondef(f.oid), 'errcode(\s*)=(\s*)''40001''', 'errcode\1=\2''PT409''', 'gi');
    execute def;
    changed := changed + 1;
  end loop;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app_private') and p.prosrc ~* 'errcode\s*=\s*''40001''') then
    raise exception 'some functions still raise 40001';
  end if;
  raise notice 'functions changed: %', changed;
end $$;

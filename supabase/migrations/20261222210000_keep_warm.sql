-- Keep the busiest data in memory during waking hours (audit 1.1, option c).
-- On Nano the host moves idle database memory to swap overnight, so the first reads of the morning
-- time out. Every 5 minutes from 06:00 to 23:00 Manila (22:00-15:00 UTC) this touches the 40 most-read
-- tables and their indexes, so they stay resident. It reads only; it changes no data.
begin;

create extension if not exists pg_cron;
create extension if not exists pg_prewarm with schema extensions;

create or replace function app_private.keep_warm() returns integer
language plpgsql security definer set search_path = '' as $$
declare r regclass; n integer := 0;
begin
  for r in
    select c.oid::regclass from pg_class c
      join pg_namespace ns on ns.oid = c.relnamespace
      left join pg_stat_user_tables s on s.relid = c.oid
      left join pg_stat_user_indexes i on i.indexrelid = c.oid
    where ns.nspname in ('public', 'app_private') and c.relkind in ('r', 'i') and c.relpersistence = 'p'
    order by coalesce(s.seq_scan + coalesce(s.idx_scan, 0), (select coalesce(t.seq_scan + coalesce(t.idx_scan, 0), 0) from pg_stat_user_tables t where t.relid = i.relid), 0) desc
    limit 160
  loop
    begin
      n := n + extensions.pg_prewarm(r, 'buffer');
    exception when others then null;  -- a relation dropped mid-loop is skipped, never an error
    end;
  end loop;
  return n;
end;
$$;
revoke all on function app_private.keep_warm() from public, anon, authenticated;

select cron.schedule('keep-warm', '*/5 22,23,0-14 * * *', 'select app_private.keep_warm()');

commit;

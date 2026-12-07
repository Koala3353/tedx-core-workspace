-- read_overview now records review checks (head_task_review), which writes. PostgREST runs STABLE
-- functions in a read-only transaction, so the write failed and Today did not load. Mark it VOLATILE.
begin;
alter function public.read_overview(uuid) volatile;
commit;

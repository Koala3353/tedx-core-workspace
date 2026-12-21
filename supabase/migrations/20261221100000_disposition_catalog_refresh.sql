-- Privacy/retention registry catch-up (audit 2026-12-21).
-- 1. tedx_assist_usage (Ask TEDx hourly question counters, keyed by auth user) was never registered.
--    Same shape as client_error_hits: a shared security counter. tedx_assist_take_question already
--    deletes each person's counters older than a day.
-- 2. Six registered tables gained columns since they were hashed (work_items: plan dates/notes/progress;
--    handoff_receipts, handoff_revisions, request_types, feature_requests, feature_request_events).
--    Their disposition queries key on id and hash the whole row, so the new columns are already covered;
--    re-record the structure hash so disposition_catalog_current() is true again.
begin;
insert into app_private.disposition_sources (source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
values ('public.tedx_assist_usage', 'security', 'shared', array['user_id','hour_start'], null,
        app_private.disposition_structure('public.tedx_assist_usage'), false)
on conflict (source_key) do nothing;
update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
  where source_key in ('public.work_items','public.handoff_receipts','public.handoff_revisions','public.request_types',
                       'app_private.feature_requests','app_private.feature_request_events')
    and structure_hash is distinct from app_private.disposition_structure(source_key);
commit;

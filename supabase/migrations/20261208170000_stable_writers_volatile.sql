-- These functions were STABLE but write (access logging via record_content_read, request form work).
-- PostgREST runs STABLE functions in a read-only transaction, so they failed with 25006
-- ("cannot execute INSERT in a read-only transaction"), e.g. a task's Files section never loaded.
begin;
alter function public.read_files(uuid) volatile;
alter function public.read_deliverable_readiness(uuid) volatile;
alter function public.request_form_options(uuid,uuid,uuid) volatile;
alter function public.validate_request_form(uuid,uuid,uuid,jsonb,bigint,uuid) volatile;
alter function public.prepare_request_form_migration(uuid,integer) volatile;
alter function public.review_request_form_migration(uuid,integer,uuid,jsonb) volatile;
alter function public.review_request_form_migration_undo(uuid,integer) volatile;
commit;

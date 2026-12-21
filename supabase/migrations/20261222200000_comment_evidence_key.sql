-- comment_evidence had no primary key (audit 4.3). A row links a comment revision to either a task
-- or a deliverable revision, so half its columns are always null and none of them can form the key.
-- A surrogate id gives it one; the registry's key columns are unchanged, only its structure hash moves.
begin;

alter table public.comment_evidence add column id uuid not null default gen_random_uuid();
alter table public.comment_evidence add constraint comment_evidence_pkey primary key (id);

update app_private.disposition_sources set structure_hash = app_private.disposition_structure(source_key)
  where source_key = 'public.comment_evidence'
    and structure_hash is distinct from app_private.disposition_structure(source_key);

commit;

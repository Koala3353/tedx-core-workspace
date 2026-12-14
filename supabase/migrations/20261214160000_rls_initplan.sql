-- Speed (Supabase advisor auth_rls_initplan): evaluate auth.uid() once per query instead of once per
-- row in two read policies. Same conditions otherwise.
begin;
alter policy comment_revision_read on public.comment_revisions using (
  public.can_read_comment(comment_id) and exists (
    select 1 from public.comments c
    where c.id = comment_revisions.comment_id and c.state <> all (array['removed'::text, 'redacted'::text])
      and (comment_revisions.state <> 'draft'::text or comment_revisions.actor_id = (select auth.uid()))));
alter policy assets_read on public.assets using (
  public.can_access_work(origin_work_item_id, 'detail'::text)
  and (state <> 'reserved'::text or created_by = (select auth.uid())));
commit;

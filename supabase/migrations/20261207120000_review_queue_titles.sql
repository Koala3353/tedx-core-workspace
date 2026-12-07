-- Review queues show what each request is, not only its tracking code (UX review round 10, #2).
--
-- list_finance_reviews and publicity_options.cases returned id, trackingId and state only, so the
-- FIN and MCD queues showed "FIN-007" or "Draft" and reviewers had to open every row. Both now also
-- return the request title, the requesting committee (the work item's lead unit, when set) and when
-- the request was started. Who can see which rows is unchanged: the same filters as before, and the
-- people listed can already open each request and read its title there.
--
-- Additive: the client accepts rows with or without the new keys.

create or replace function public.list_finance_reviews(p_term_id uuid)returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.term_memberships;rows jsonb;begin
 m:=app_private.request_actor(p_term_id);select coalesce(jsonb_agg(jsonb_build_object('id',q.work_item_id,'trackingId',q.tracking_id,'state',q.request_state,
   'title',q.title,'committee',q.unit_name,'createdAt',q.created_at)order by q.tracking_id),'[]')into rows from(
 select r.work_item_id,r.tracking_id,r.request_state,w.title,u.name unit_name,w.created_at from public.requests r join public.request_types t on t.id=r.request_type_id join public.work_items w on w.id=r.work_item_id
   left join public.org_units u on u.id=w.lead_unit_id
   where r.term_id=p_term_id and t.governed_kind='fin'and w.archived_at is null and r.current_revision>0 and app_private.finance_role(p_term_id,m.id,r.receiving_unit_id)is not null order by r.tracking_id limit 100)q;
 return jsonb_build_object('items',rows);
end$$;

create or replace function public.publicity_options(p_term_id uuid)returns jsonb language plpgsql stable security definer set search_path='' as $$declare m public.term_memberships;begin
 m:=app_private.request_actor(p_term_id);
 return jsonb_build_object('types',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label,'formVersionId',form_version_id,'workflowVersionId',workflow_version_id,'ready',app_private.request_route_ready(t)))from public.request_types t where term_id=p_term_id and governed_kind='mcd'and archived_at is null),'[]'),
 'deliverables',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',title))from(select id,title from public.work_items where term_id=p_term_id and kind='deliverable'and archived_at is null and public.can_access_work(id,'detail')order by title,id limit 100)d),'[]'),
 'financePlans',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',tracking_id))from(select f.id,r.tracking_id from public.finance_revisions f join public.requests r on r.current_revision_id=f.request_revision_id join public.work_items w on w.id=r.work_item_id where f.term_id=p_term_id and w.owner_member_id=m.member_id and w.archived_at is null and r.request_state<>'cancelled'and public.can_access_work(w.id,'detail')order by r.tracking_id limit 100)f),'[]'),
 'cases',coalesce((select jsonb_agg(jsonb_build_object('id',q.work_item_id,'trackingId',q.tracking_id,'state',q.request_state,'title',q.title,'committee',q.unit_name,'createdAt',q.created_at)order by q.updated_at desc,q.work_item_id)from(
   select r.work_item_id,r.tracking_id,r.request_state,w.title,u.name unit_name,w.created_at,w.updated_at from public.requests r join public.request_types t on t.id=r.request_type_id join public.work_items w on w.id=r.work_item_id
   left join public.org_units u on u.id=w.lead_unit_id
   where r.term_id=p_term_id and t.governed_kind='mcd'and w.archived_at is null and(w.owner_member_id=m.member_id or(app_private.publicity_assignment(r,m.id)).id is not null)order by w.updated_at desc,w.id limit 100)q),'[]'));
end$$;

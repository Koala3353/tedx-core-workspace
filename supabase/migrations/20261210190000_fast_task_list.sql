-- Work list speed: read_tasks built the full task card (public.read_task, with its permission checks and
-- read log) for every task the viewer could see, then threw away all but one page. Committee tasks took
-- 2.4-2.9 s for 44 tasks and could hit the 8 s statement limit as the term fills up. Matching, search,
-- facets and sorting now use the task's own columns; the card is built only for the 20 rows on the page.
CREATE OR REPLACE FUNCTION app_private.p46_read_read_tasks(p_term_id uuid, p_view text DEFAULT 'assigned'::text, p_page integer DEFAULT 1, p_filters jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare member uuid;result jsonb;q text;units uuid[];states text[];begin
 if p_view not in ('assigned','created','watching','overdue','unit') or p_view is null or p_page is null or p_page not between 1 and 10000 then raise exception using errcode='22023',message='command_validation_failed';end if;
 q:=app_private.list_filter_query(coalesce(p_filters,'{}'::jsonb));
 units:=app_private.list_filter_units(coalesce(p_filters,'{}'::jsonb));
 states:=app_private.list_filter_values(coalesce(p_filters,'{}'::jsonb),'states',array['todo','in_progress','blocked','ready_for_review','done','cancelled']);
 select member_id into member from public.term_memberships where id=public.current_term_membership(p_term_id);
 with permitted as materialized(select w.id,w.due_on,w.due_at,w.owner_display_name,w.lead_unit_id,t.assigned_unit_id,w.title,t.assignee_name,t.workflow_state::text as state from public.work_items w join public.tasks t on t.work_item_id=w.id
 where w.term_id=p_term_id and w.archived_at is null and member is not null and public.can_access_work(w.id,'detail') and
 case p_view when 'assigned' then (t.assignee_id=member or exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=member)) when 'created' then w.created_by=auth.uid()
 when 'watching' then t.assignee_id is distinct from member and not exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=member) and exists(select 1 from public.record_grants g where g.work_item_id=w.id and app_private.work_grant_matches(g))
 when 'unit' then app_private.task_manager(w) else t.workflow_state not in ('done','cancelled') and (t.assignee_id=member or w.owner_member_id=member or app_private.task_participant(w.id)) and coalesce(w.due_at<statement_timestamp(),w.due_on<(statement_timestamp() at time zone 'Asia/Manila')::date,false) end),
 marked as materialized(select p.*,
   (q is null or app_private.list_search_match(concat_ws(' ',p.title,app_private.work_reference(p.id)->>'value',p.assignee_name,p.owner_display_name,
     (select string_agg(u.name,' ') from public.org_units u where u.id in (p.lead_unit_id,p.assigned_unit_id))),q)) as match_q,
   (units is null or p.lead_unit_id=any(units) or p.assigned_unit_id=any(units)) as match_unit,
   (states is null or p.state=any(states)) as match_state
  from permitted p),
 filtered as(select * from marked where match_q and match_unit and match_state),
 page as(select f.*,public.read_task(f.id)-array['body','checklist','evidence','parentId'] as item from (select * from filtered order by coalesce(due_at,(due_on+1)::timestamp at time zone 'Asia/Manila') nulls last,id limit 20 offset(p_page-1)*20) f)
 select jsonb_build_object('items',coalesce((select jsonb_agg(item order by coalesce(due_at,(due_on+1)::timestamp at time zone 'Asia/Manila') nulls last,id)from page),'[]'),
  'total',(select count(*)from filtered),'page',p_page,'unfilteredTotal',(select count(*)from permitted),
  'facets',jsonb_build_object(
   'units',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'count',x.n) order by u.name,u.id)
     from (select unit_id,count(distinct m.id) n from marked m cross join lateral unnest(array[m.lead_unit_id,m.assigned_unit_id]) unit_id
       where m.match_q and m.match_state and unit_id is not null group by unit_id) x join public.org_units u on u.id=x.unit_id),'[]'::jsonb),
   'states',coalesce((select jsonb_object_agg(s,n) from (select state s,count(*) n from marked where match_q and match_unit and state is not null group by 1) x),'{}'::jsonb)))
 into result;return result;end$function$;

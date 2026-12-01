-- Workspace search, round 10: one ranked, personal, permission-filtered search for the header
-- palette and the /search page.
--
-- What was wrong with search_workspace(p_term_id,p_query,p_filters,p_cursor) (20261030005300):
--  * No ranking at all: results came back ordered by (kind, uuid), so an exact title match or your
--    own task could sit below twenty unrelated rows.
--  * Not personal: nothing knew which tasks are assigned to you, created by you, shared with you,
--    or belong to your committee.
--  * Whole-word matching only (plainto_tsquery) plus a strict 0.6 word-similarity threshold, so
--    "venu" or "sponsr" often found nothing; multi-word queries in another order failed.
--  * References had to be typed exactly ("TASK-002"); "task 2" or "TASK-2" found nothing.
--  * Announcements, calendar events, committees, files and committee links were never searched;
--    people were searched by reading the whole directory every time.
--  * It authorized every candidate and counted them all before paging.
--
-- New: public.search_workspace(p_term uuid, p_query text, p_limit integer, p_kinds text[] default null)
-- returns typed rows (kind,id,title,subtitle,href,rank,reason,reference,state,due_on).
--  * The old four-argument function stays, untouched, so clients still calling it keep working.
--    The argument names (p_term vs p_term_id) and types (integer vs jsonb) differ, so positional
--    SQL calls and PostgREST named-argument calls each resolve to exactly one function.
--  * Empty or one-letter query: the caller's own open work (assigned, shared, created, owned),
--    soonest due first. That is the palette's zero state.
--  * Otherwise ranked: exact reference (TASK-002, DEL-1, "task 2", LOG-007) first, then work
--    assigned to / shared with / created by / owned by the caller, then the caller's committee,
--    then open work due soonest, then recently changed, then text quality (exact title, prefix,
--    word start, every word, trigram similarity). The client adds a small boost for items this
--    person opened recently or often (kept in their own browser only).
--  * Visibility is exactly the list readers' rules, applied before anything is returned:
--      tasks                public.can_access_work(id,'detail')          (read_tasks)
--      deliverables         public.can_access_work(id,'summary')         (read_deliverables)
--      requests             app_private.request_readable(term,id)        (read_request, old search)
--      guides, glossary     app_private.resource_visible(id)             (read_resources)
--      announcements        app_private.visible_announcements(term,id)   (read_announcements)
--      calendar events      app_private.calendar_visible(w,e)            (read_calendar)
--      people               read_directory's own predicate (directory.read + active core roster)
--      committees           active org units of the term (the committee pages every member sees)
--      files                read_files' rule: linked to a task or deliverable the caller may open
--                           in detail, origin work also readable, never reserved, never room-booking
--                           evidence. Only the file name is returned; the link opens the work item.
--      committee links      app_private.committee_link_reader(term,unit) (read_committee_links).
--                           Only the link title is returned, never the URL; the row opens the
--                           committee page.
--    The caller must be a core member with workspace.read (app_private.request_actor), as before.
--    Only titles and names the caller is already shown are returned. Guide bodies are matched only
--    for guides the caller may open and are never returned.
--  * Fast: each source narrows with an indexed predicate, keeps only its best candidates, and only
--    then runs the per-row permission check on that short list. Guides and announcements are
--    checked for visibility before matching, so text the caller cannot see (a guide body they may
--    not open, an unpublished announcement draft) can never decide whether a row comes back.
--  * A query with no letters or digits returns nothing (no accidental "match everything").
--  * Each call is recorded in restricted_access_events under the existing 'search_workspace'
--    endpoint, like the wrapped reader. The query text is never logged.
begin;

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
do $$begin
 if exists(select 1 from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname in('pg_trgm','unaccent')and n.nspname<>'extensions')then
  raise exception using errcode='55000',message='search_extension_schema_unavailable';
 end if;
 if to_regprocedure('app_private.search_text(text)')is null
  or to_regprocedure('app_private.visible_announcements(uuid,uuid)')is null
  or to_regprocedure('app_private.calendar_visible(public.work_items,public.calendar_events)')is null
  or to_regprocedure('app_private.resource_visible(uuid)')is null
  or to_regprocedure('app_private.request_readable(uuid,uuid)')is null
  or to_regprocedure('app_private.request_actor(uuid,boolean)')is null
  or to_regprocedure('app_private.record_content_read(text,uuid,uuid,boolean)')is null
  or to_regprocedure('app_private.committee_link_reader(uuid,uuid)')is null
  or to_regprocedure('public.can_access_work(uuid,text)')is null
  or to_regclass('app_private.committee_links')is null
  or not exists(select 1 from public.restricted_read_endpoints where endpoint='search_workspace')then
  raise exception using errcode='55000',message='search_dependencies_missing';
 end if;
end$$;

-- Trigram indexes on every name or title this search reads. Work titles (tasks, deliverables,
-- requests) and guide label+body already have trigram and full-text indexes from 20261030005300.
create index if not exists search_member_name_trigrams on public.members
 using gin(app_private.search_text(display_name)extensions.gin_trgm_ops);
create index if not exists search_unit_name_trigrams on public.org_units
 using gin(app_private.search_text(name||' '||code)extensions.gin_trgm_ops)where archived_at is null;
create index if not exists search_calendar_title_trigrams on public.calendar_events
 using gin(app_private.search_text(title)extensions.gin_trgm_ops);
create index if not exists search_guide_label_trigrams on public.resource_versions
 using gin(app_private.search_text(label)extensions.gin_trgm_ops)where published;
create index if not exists search_asset_name_trigrams on public.assets
 using gin(app_private.search_text(filename)extensions.gin_trgm_ops)where state<>'reserved'and not room_booking_evidence;
create index if not exists search_committee_link_trigrams on app_private.committee_links
 using gin(app_private.search_text(title)extensions.gin_trgm_ops)where archived_at is null;
-- "Created by me" for the zero state (owner, assignee and collaborator lookups are indexed already).
create index if not exists search_work_creator on public.work_items(term_id,created_by)where archived_at is null;

create function public.search_workspace(p_term uuid,p_query text,p_limit integer,p_kinds text[] default null)
returns table(kind text,id uuid,title text,subtitle text,href text,rank real,reason text,reference text,state text,due_on date)
language plpgsql volatile security definer set search_path='' set pg_trgm.word_similarity_threshold='0.5' as $$
#variable_conflict use_column
declare
 v_actor public.term_memberships;
 v_member uuid;
 v_uid uuid:=auth.uid();
 v_today date:=(statement_timestamp()at time zone 'Asia/Manila')::date;
 v_q text;v_needle text;v_words text[];v_patterns text[];v_lead text;v_prefix text;
 v_lim integer;v_pool integer;v_kinds text[];v_units uuid[];v_directory boolean;
 v_parts text[];v_ref_work text;v_ref_request text;v_count bigint;
 v_all constant text[]:=array['task','deliverable','request','person','committee','guide','glossary','announcement','event','file','link'];
begin
 v_actor:=app_private.request_actor(p_term);
 v_member:=v_actor.member_id;
 v_lim:=coalesce(p_limit,20);
 if v_lim not between 1 and 50 or length(coalesce(p_query,''))>200 or coalesce(p_query,'')~'[[:cntrl:]]'
  or coalesce(cardinality(p_kinds),0)>16 or exists(select 1 from unnest(p_kinds)x where x is null or not(x=any(v_all)))then
  raise exception using errcode='22023',message='command_validation_failed';
 end if;
 v_q:=btrim(coalesce(p_query,''));
 if length(v_q)>120 then raise exception using errcode='22023',message='command_validation_failed';end if;
 v_kinds:=case when coalesce(cardinality(p_kinds),0)=0 then v_all else p_kinds end;
 v_pool:=greatest(v_lim*4,40);

 -- The caller's active committees this term.
 select coalesce(array_agg(distinct um.unit_id),'{}')into v_units
 from public.unit_memberships um join public.org_units u on u.id=um.unit_id and u.archived_at is null
 where um.term_membership_id=v_actor.id and um.term_id=p_term and um.status='active'
  and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp();

 ------------------------------------------------------------------------------------------------
 -- Zero state: the caller's own open tasks and deliverables, soonest due (overdue) first.
 ------------------------------------------------------------------------------------------------
 if length(v_q)<2 then
  return query
  with mine as materialized(
   select t.work_item_id as wid from public.tasks t where t.term_id=p_term and t.assignee_id=v_member
   union select c.work_item_id from public.task_collaborators c where c.term_id=p_term and c.member_id=v_member
   union select w.id from public.work_items w
    where w.organization_id=v_actor.organization_id and w.term_id=p_term and w.owner_member_id=v_member and w.kind in('task','deliverable')
   union select w.id from public.work_items w where w.term_id=p_term and w.created_by=v_uid and w.archived_at is null and w.kind='task'
  ),open_work as materialized(
   select w.id as wid,w.kind as k,w.title as ttl,w.lead_unit_id as unit_id,w.updated_at as upd,
    coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date)as due,
    coalesce(t.workflow_state,d.workflow_state)as st,
    case when t.assignee_id=v_member then 'assigned'
     when exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=v_member)then 'collaborating'
     when w.created_by=v_uid then 'created' else 'owner' end as why
   from mine m join public.work_items w on w.id=m.wid
   left join public.tasks t on t.work_item_id=w.id left join public.deliverables d on d.work_item_id=w.id
   where w.term_id=p_term and w.archived_at is null and w.kind=any(v_kinds)
    and((w.kind='task'and t.workflow_state not in('done','cancelled'))or(w.kind='deliverable'and d.workflow_state not in('accepted','cancelled')))
   order by coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date)nulls last,w.updated_at desc,w.id
   limit v_pool
  ),allowed as materialized(
   select o.*from open_work o
   where(o.k='task'and public.can_access_work(o.wid,'detail'))or(o.k='deliverable'and public.can_access_work(o.wid,'summary'))
  )
  select a.k,a.wid,a.ttl,coalesce(u.name,''),
   case a.k when 'task'then '/tasks/'else '/deliverables/'end||a.wid::text,
   (case when a.due is null then 0 else 1000-least(greatest(a.due-v_today+100,0),999)end)::real,
   a.why,r.reference_text,a.st,a.due
  from allowed a left join public.work_references r on r.work_item_id=a.wid left join public.org_units u on u.id=a.unit_id
  order by a.due nulls last,a.upd desc,a.wid
  limit v_lim;
  get diagnostics v_count=row_count;
  perform app_private.record_content_read('search_workspace',p_term,null::uuid,v_count>0);
  return;
 end if;

 ------------------------------------------------------------------------------------------------
 -- Search.
 ------------------------------------------------------------------------------------------------
 v_needle:=coalesce(app_private.search_text(v_q),'');
 v_words:=array(select s.x from regexp_split_to_table(v_needle,'\s+')with ordinality as s(x,n)where s.x<>''order by s.n limit 6);
 -- LIKE patterns with %, _ and \ escaped (backslash is the default LIKE escape).
 v_patterns:=array(select '%'||replace(replace(replace(w.x,'\','\\'),'%','\%'),'_','\_')||'%'from unnest(v_words)as w(x));
 v_lead:=(select p.x from unnest(v_patterns)as p(x)order by length(p.x)desc,p.x limit 1);
 v_prefix:=replace(replace(replace(v_needle,'\','\\'),'%','\%'),'_','\_')||'%';
 -- No words: the title branches match nothing (LIKE null is never true); references still work.
 if v_lead is null then v_patterns:=array[null::text];end if;

 -- References: "TASK-002", "task 2", "DEL-1", "del #12"; request tracking IDs "LOG-7", "LOG-007".
 v_parts:=regexp_match(v_q,'^(task|del|deliverable)[\s#-]*0*([0-9]{1,15})$','i');
 if v_parts is not null then
  v_ref_work:=(case when lower(v_parts[1])='task'then 'TASK-'else 'DEL-'end)||lpad(v_parts[2],greatest(3,length(v_parts[2])),'0');
 end if;
 v_parts:=regexp_match(upper(v_q),'^([A-Z][A-Z0-9_-]{0,39})-0*([0-9]{1,15})$');
 if v_parts is not null then
  v_ref_request:=v_parts[1]||'-'||lpad(v_parts[2],greatest(3,length(v_parts[2])),'0');
 end if;

 -- Nothing searchable ("!!", "--"): answer empty rather than matching every title.
 if coalesce(cardinality(v_words),0)=0 and v_ref_work is null and v_ref_request is null then
  perform app_private.record_content_read('search_workspace',p_term,null::uuid,false);
  return;
 end if;

 v_directory:='person'=any(v_kinds)and public.has_capability(p_term,'directory.read');

 return query
 with
 -- Work: tasks, deliverables and the caller's own requests. Indexed title match or exact reference.
 work_hits as materialized(
  select w.id as wid from public.work_items w
  where w.term_id=p_term and w.kind in('task','deliverable','request')and w.archived_at is null and w.kind=any(v_kinds)
   and((app_private.search_text(w.title)like v_lead and app_private.search_text(w.title)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(w.title))
  union select r.work_item_id from public.work_references r where v_ref_work is not null and r.term_id=p_term and r.reference_text=v_ref_work
  union select r.work_item_id from public.requests r where v_ref_request is not null and r.term_id=p_term and r.tracking_id=v_ref_request
 ),work_facts as materialized(
  select w.id as wid,w.kind as k,w.title as ttl,w.lead_unit_id as unit_id,w.updated_at as upd,
   coalesce(w.due_on,(w.due_at at time zone 'Asia/Manila')::date)as due,
   coalesce(t.workflow_state,d.workflow_state,req.request_state)as st,
   coalesce(wr.reference_text,req.tracking_id)as refx,
   app_private.search_text(w.title)as h,
   (coalesce(wr.reference_text=v_ref_work,false)or coalesce(req.tracking_id=v_ref_request,false))as is_ref,
   coalesce(t.assignee_id=v_member,false)as is_assigned,
   exists(select 1 from public.task_collaborators c where c.work_item_id=w.id and c.member_id=v_member)as is_shared,
   coalesce(w.created_by=v_uid,false)as is_creator,
   (w.owner_member_id=v_member)as is_owner,
   (coalesce(w.lead_unit_id=any(v_units),false)or coalesce(t.assigned_unit_id=any(v_units),false))as in_committee,
   coalesce(t.workflow_state in('done','cancelled')or d.workflow_state in('accepted','cancelled')
    or req.request_state in('rejected','completed','cancelled'),false)as is_closed
  from work_hits hit join public.work_items w on w.id=hit.wid
  left join public.tasks t on t.work_item_id=w.id left join public.deliverables d on d.work_item_id=w.id
  left join public.requests req on req.work_item_id=w.id left join public.work_references wr on wr.work_item_id=w.id
  where w.term_id=p_term and w.archived_at is null and w.kind=any(v_kinds)
 ),work_scored as materialized(
  select f.*,
   ((case when f.is_ref then 1000 else 0 end)
   +(case when f.is_assigned then 400 when f.is_shared then 350 when f.is_creator then 340 when f.is_owner then 300 when f.in_committee then 150 else 0 end)
    *(case when f.is_ref or f.h like all(v_patterns)then 1.0 else 0.5 end)
   +100*(case when f.h=v_needle then 1.0
     when f.h like v_prefix then 0.9
     when strpos(' '||f.h,' '||v_needle)>0 then 0.8
     when f.h like all(v_patterns)then 0.65
     else 0.6*extensions.word_similarity(v_needle,f.h)end)
   +40*exp(-greatest(extract(epoch from statement_timestamp()-f.upd)::float8/86400,0)/14)
   +(case when f.is_closed or f.due is null then 0 when f.due<v_today then 50 else 50*exp(-(f.due-v_today)::float8/7)end)
   -(case when f.is_closed then 80 else 0 end))::float8 as score
  from work_facts f
  order by score desc,f.wid
  limit v_pool
 ),work_rows as materialized(
  select s.k,s.wid,s.ttl,coalesce(u.name,'')as sub,
   case s.k when 'task'then '/tasks/'||s.wid when 'deliverable'then '/deliverables/'||s.wid else '/requests/'||p_term||'/'||s.wid end as link,
   s.score,
   case when s.is_ref then 'reference'when s.is_assigned then 'assigned'when s.is_shared then 'collaborating'when s.is_creator then 'created'
    when s.is_owner then 'owner'when s.in_committee then 'committee'when s.upd>statement_timestamp()-interval '3 days'then 'recent'else 'match'end as why,
   s.refx,s.st,s.due
  from work_scored s left join public.org_units u on u.id=s.unit_id
  where(s.k='task'and public.can_access_work(s.wid,'detail'))
   or(s.k='deliverable'and public.can_access_work(s.wid,'summary'))
   or(s.k='request'and app_private.request_readable(p_term,s.wid))
 ),
 -- People: read_directory's predicate, narrowed by an indexed name match.
 people_rows as materialized(
  select 'person'::text as k,mem.id as wid,mem.display_name as ttl,
   coalesce((select string_agg(distinct u.name,', ')from public.unit_memberships um join public.org_units u on u.id=um.unit_id and u.archived_at is null
    where um.term_membership_id=tm.id and um.status='active'and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp()),'')as sub,
   '/people?contact='||mem.id||'&term='||p_term as link,
   (100*(case when app_private.search_text(mem.display_name)=v_needle then 1.0
     when app_private.search_text(mem.display_name)like v_prefix then 0.9
     when strpos(' '||app_private.search_text(mem.display_name),' '||v_needle)>0 then 0.85
     when app_private.search_text(mem.display_name)like all(v_patterns)then 0.65
     else 0.6*extensions.word_similarity(v_needle,app_private.search_text(mem.display_name))end)
    +(case when mate.yes then 150 else 0 end))::float8 as score,
   case when mate.yes then 'committee'else 'match'end as why,
   null::text as refx,null::text as st,null::date as due
  from public.members mem join public.term_memberships tm on tm.member_id=mem.id and tm.organization_id=mem.organization_id
  cross join lateral(select exists(select 1 from public.unit_memberships um where um.term_membership_id=tm.id and um.unit_id=any(v_units)and um.status='active'
   and um.effective_from<=statement_timestamp()and um.effective_to>statement_timestamp())as yes)mate
  where v_directory and tm.term_id=p_term and tm.membership_kind='core'and tm.status='active'and mem.account_state='active'
   and tm.joined_at<=statement_timestamp()and tm.ends_at>statement_timestamp()
   and((app_private.search_text(mem.display_name)like v_lead and app_private.search_text(mem.display_name)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(mem.display_name))
  order by score desc,mem.id limit v_pool
 ),
 -- Committees of this term.
 committee_rows as materialized(
  select 'committee'::text as k,u.id as wid,u.name as ttl,u.code as sub,'/team/committees/'||u.code as link,
   ((case when upper(v_q)=u.code or app_private.search_text(u.name)=v_needle then 900 else 0 end)
    +100*(case when app_private.search_text(u.name)like v_prefix or lower(u.code)like v_prefix then 0.9
     when strpos(' '||app_private.search_text(u.name),' '||v_needle)>0 then 0.8
     when app_private.search_text(u.name||' '||u.code)like all(v_patterns)then 0.65
     else 0.6*extensions.word_similarity(v_needle,app_private.search_text(u.name||' '||u.code))end)
    +(case when u.id=any(v_units)then 150 else 0 end))::float8 as score,
   case when u.id=any(v_units)then 'committee'else 'match'end as why,
   null::text as refx,null::text as st,null::date as due
  from public.org_units u
  where 'committee'=any(v_kinds)and u.term_id=p_term and u.archived_at is null
   and(upper(v_q)=u.code
    or(app_private.search_text(u.name||' '||u.code)like v_lead and app_private.search_text(u.name||' '||u.code)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(u.name||' '||u.code))
  order by score desc,u.id limit v_pool
 ),
 -- Guides and glossary: published version only, label first, body by full-text.
 guide_hits as materialized(
  select w.id as wid,r.kind as k,v.label as ttl,w.lead_unit_id as unit_id,r.essential,
   (case when app_private.search_text(v.label)=v_needle or v.alias=lower(v_q)then 1.0
    when app_private.search_text(v.label)like v_prefix then 0.9
    when strpos(' '||app_private.search_text(v.label),' '||v_needle)>0 then 0.8
    when app_private.search_text(v.label)like all(v_patterns)then 0.65
    when v_needle operator(extensions.<%)app_private.search_text(v.label)then 0.6*extensions.word_similarity(v_needle,app_private.search_text(v.label))
    else 0.25 end)::float8 as tq
  from public.resources r join public.work_items w on w.id=r.work_item_id
  join public.resource_versions v on v.resource_id=r.work_item_id and v.version=r.published_version and v.published
  where w.term_id=p_term and w.archived_at is null and r.kind=any(v_kinds)
   and app_private.resource_visible(w.id)
   and((app_private.search_text(v.label)like v_lead and app_private.search_text(v.label)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(v.label)
    or v.alias=lower(v_q)
    or to_tsvector('simple',app_private.search_text(v.label||' '||v.body))@@plainto_tsquery('simple',v_needle))
  order by tq desc,w.id limit v_pool
 ),guide_rows as materialized(
  select g.k,g.wid,g.ttl,coalesce(u.name,'For everyone')as sub,'/resources?resource='||g.wid||'&term='||p_term as link,
   (100*g.tq+(case when g.essential then 20 else 0 end)+(case when g.unit_id=any(v_units)then 60 else 0 end))::float8 as score,
   case when g.unit_id=any(v_units)then 'committee'else 'match'end as why,null::text as refx,null::text as st,null::date as due
  from guide_hits g left join public.org_units u on u.id=g.unit_id
 ),
 -- Announcements: the announcements reader decides visibility first (audience, validity,
 -- published only), exactly as read_announcements does; only then is the published title matched.
 -- Matching draft titles would let a search reveal words in an unpublished draft.
 bulletin_seen as materialized(
  select va.announcement_id as wid,va.publication as pub,app_private.search_text(va.publication->>'title')as h
  from app_private.visible_announcements(p_term,null::uuid)va
  where 'announcement'=any(v_kinds)
 ),bulletin_rows as materialized(
  select 'announcement'::text as k,b.wid,b.pub->>'title' as ttl,coalesce(b.pub->'audience'->>'name','')as sub,
   '/announcements/'||b.wid as link,
   (100*(case when b.h=v_needle then 1.0
     when b.h like v_prefix then 0.9
     when strpos(' '||b.h,' '||v_needle)>0 then 0.8
     when b.h like all(v_patterns)then 0.65
     else 0.6*extensions.word_similarity(v_needle,b.h)end)
    +40*exp(-greatest(extract(epoch from statement_timestamp()-(b.pub->>'publishedAt')::timestamptz)::float8/86400,0)/14)
    +(case when coalesce((b.pub->>'pinned')::boolean,false)then 20 else 0 end)
    -(case when coalesce((b.pub->>'expired')::boolean,false)then 40 else 0 end))::float8 as score,
   case when(b.pub->>'publishedAt')::timestamptz>statement_timestamp()-interval '3 days'then 'recent'else 'match'end as why,
   null::text as refx,null::text as st,((b.pub->>'publishedAt')::timestamptz at time zone 'Asia/Manila')::date as due
  from bulletin_seen b
  where b.h is not null and((b.h like v_lead and b.h like all(v_patterns))or v_needle operator(extensions.<%)b.h)
  order by score desc,b.wid limit v_pool
 ),
 -- Calendar events: the calendar reader's own visibility rule.
 event_rows as materialized(
  select 'event'::text as k,w.id as wid,e.title as ttl,e.location as sub,
   '/calendar?month='||to_char(x.evday,'YYYY-MM')||'&event=local:'||w.id as link,
   (100*(case when app_private.search_text(e.title)=v_needle then 1.0
     when app_private.search_text(e.title)like v_prefix then 0.9
     when strpos(' '||app_private.search_text(e.title),' '||v_needle)>0 then 0.8
     when app_private.search_text(e.title)like all(v_patterns)then 0.65
     else 0.6*extensions.word_similarity(v_needle,app_private.search_text(e.title))end)
    +(case when x.evday>=v_today then 60*exp(-(x.evday-v_today)::float8/14)else -40 end)
    +(case when w.lead_unit_id=any(v_units)then 60 else 0 end)
    -(case when e.state='cancelled'then 80 else 0 end))::float8 as score,
   case when w.lead_unit_id=any(v_units)then 'committee'when x.evday between v_today and v_today+7 then 'soon'else 'match'end as why,
   null::text as refx,e.state as st,x.evday as due
  from public.calendar_events e join public.work_items w on w.id=e.work_item_id
  cross join lateral(select coalesce(e.start_on,(e.starts_at at time zone 'Asia/Manila')::date)as evday)x
  where 'event'=any(v_kinds)and w.term_id=p_term and w.archived_at is null
   and((app_private.search_text(e.title)like v_lead and app_private.search_text(e.title)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(e.title))
   and app_private.calendar_visible(w,e)
  order by score desc,w.id limit v_pool
 ),
 -- Files: read_files' rule. Name match first (indexed), then both permission checks on the short list.
 file_hits as materialized(
  select a.id as aid,a.filename as ttl,a.origin_work_item_id as origin,w.id as wid,w.kind as wk,w.title as wtitle,a.created_at,
   app_private.search_text(a.filename)as h
  from public.assets a join public.asset_links l on l.asset_id=a.id
  join public.work_items w on w.id=l.work_item_id
  where 'file'=any(v_kinds)and a.state<>'reserved'and not a.room_booking_evidence
   and w.term_id=p_term and w.kind in('task','deliverable')and w.archived_at is null
   and((app_private.search_text(a.filename)like v_lead and app_private.search_text(a.filename)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(a.filename))
  order by a.created_at desc,a.id limit v_pool
 ),file_rows as materialized(
  select distinct on(f.aid)'file'::text as k,f.aid as wid,f.ttl,f.wtitle as sub,
   case f.wk when 'task'then '/tasks/'else '/deliverables/'end||f.wid as link,
   (100*(case when f.h=v_needle then 1.0 when f.h like v_prefix then 0.9 when strpos(' '||f.h,' '||v_needle)>0 then 0.8
     when f.h like all(v_patterns)then 0.65 else 0.6*extensions.word_similarity(v_needle,f.h)end)
    +30*exp(-greatest(extract(epoch from statement_timestamp()-f.created_at)::float8/86400,0)/14))::float8 as score,
   case when f.created_at>statement_timestamp()-interval '3 days'then 'recent'else 'match'end as why,
   null::text as refx,null::text as st,null::date as due
  from file_hits f
  where public.can_access_work(f.wid,'detail')and public.can_access_work(f.origin,'detail')
  order by f.aid,f.created_at desc
 ),
 -- Committee links: read_committee_links' rule (committee members, heads, full admins). No URL is returned.
 link_rows as materialized(
  select 'link'::text as k,l.id as wid,l.title as ttl,u.name as sub,'/team/committees/'||u.code as link,
   (100*(case when app_private.search_text(l.title)=v_needle then 1.0
     when app_private.search_text(l.title)like v_prefix then 0.9
     when strpos(' '||app_private.search_text(l.title),' '||v_needle)>0 then 0.8
     when app_private.search_text(l.title)like all(v_patterns)then 0.65
     else 0.6*extensions.word_similarity(v_needle,app_private.search_text(l.title))end)
    +(case when l.pinned then 15 else 0 end)+(case when l.unit_id=any(v_units)then 60 else 0 end))::float8 as score,
   case when l.unit_id=any(v_units)then 'committee'else 'match'end as why,
   null::text as refx,null::text as st,null::date as due
  from app_private.committee_links l join public.org_units u on u.id=l.unit_id and u.archived_at is null
  where 'link'=any(v_kinds)and l.term_id=p_term and l.archived_at is null
   and((app_private.search_text(l.title)like v_lead and app_private.search_text(l.title)like all(v_patterns))
    or v_needle operator(extensions.<%)app_private.search_text(l.title))
   and app_private.committee_link_reader(p_term,l.unit_id)
  order by score desc,l.id limit v_pool
 ),
 everything as(
  select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from work_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from people_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from committee_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from guide_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from bulletin_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from event_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from file_rows a
  union all select a.k,a.wid,a.ttl,a.sub,a.link,a.score,a.why,a.refx,a.st,a.due from link_rows a
 )
 select e.k,e.wid,e.ttl,e.sub,e.link,e.score::real,e.why,e.refx,e.st,e.due
 from everything e where e.ttl is not null
 order by e.score desc,e.ttl,e.wid
 limit v_lim;
 get diagnostics v_count=row_count;
 perform app_private.record_content_read('search_workspace',p_term,null::uuid,v_count>0);
end$$;

revoke all on function public.search_workspace(uuid,text,integer,text[])from public,anon,authenticated,service_role;
grant execute on function public.search_workspace(uuid,text,integer,text[])to authenticated;

notify pgrst,'reload schema';
commit;

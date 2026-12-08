-- Round 10 owner decision: a hand-off to another committee can carry working links (Drive, Docs, Sheets,
-- Slides, Canva: whatever save_working_link accepted on the task), not only finalized uploads.
--
-- 1. A hand-off needs a Done task plus at least one of: a finalized upload manifest (unchanged path) or
--    one or more working links attached to the source task (asset_links on the source, kind working_link).
-- 2. The chosen links are snapshotted into handoff_revisions.links at submit time (asset id, version,
--    title, URL, label), so the receiver sees exactly what was handed over even if the task's links are
--    edited later. Links carry no integrity hash: they are "a link, not a frozen copy".
-- 3. submit_handoff / submit_handoff_with_next_task gain a trailing p_link_asset_ids uuid[] (default null);
--    p_manifest_id may be null when links are given. Old calls behave exactly as before (same payloads).
-- 4. read_handoff returns package.links; handoff_submission_options returns the task's eligible links.
-- 5. Receipts may have no manifest; the receipt integrity check compares manifests null-safely.
-- 6. Fix: accepting a hand-off made by submit_handoff_with_next_task failed on a duplicate read grant.
begin;

alter table public.handoff_revisions add column links jsonb not null default '[]'::jsonb;
alter table public.handoff_revisions alter column manifest_id drop not null, alter column manifest_sha256 drop not null;
alter table public.handoff_revisions add constraint handoff_revision_links_shape check(jsonb_typeof(links)='array' and jsonb_array_length(links)<=20),
 add constraint handoff_revision_has_material check((manifest_id is null)=(manifest_sha256 is null) and(manifest_id is not null or jsonb_array_length(links)>0));
alter table public.handoff_receipts alter column manifest_id drop not null, alter column manifest_sha256 drop not null;

-- Receipt integrity, null-safe on the manifest (a links-only hand-off has none).
create or replace function app_private.handoff_integrity()returns trigger language plpgsql security definer set search_path='' as $$declare h public.handoffs;begin
 select * into h from public.handoffs where id=case when tg_table_name='handoffs'then(to_jsonb(new)->>'id')::uuid else(to_jsonb(new)->>'handoff_id')::uuid end;
 if(h.state='accepted')is distinct from exists(select 1 from public.handoff_receipts x join public.handoff_revisions r on r.handoff_id=x.handoff_id and r.revision=x.revision where x.handoff_id=h.id and x.revision=h.current_revision and x.receiver_member_id=h.receiver_member_id and x.manifest_id is not distinct from r.manifest_id and x.manifest_sha256 is not distinct from r.manifest_sha256 and x.criteria=r.criteria and x.next_task_id is not distinct from h.next_task_id and((h.next_task_id is null and x.next_version is null)or exists(select 1 from public.work_items w join public.tasks t on t.work_item_id=w.id where w.id=h.next_task_id and w.version>=x.next_version and t.workflow_state<>'todo')))then raise exception using errcode='23514',message='handoff_receipt_required';end if;return null;
end$$;

-- Links the source task's owner may hand off: working links attached to the task that they can still read.
create function app_private.handoff_link_candidates(p_source_task_id uuid)returns setof public.assets language sql stable security definer set search_path='' as $$
 select a.* from public.asset_links l join public.assets a on a.id=l.asset_id
 where l.work_item_id=p_source_task_id and a.kind='working_link'and a.state='working'and a.source_url is not null and public.can_access_work(a.origin_work_item_id,'detail')
$$;

drop function public.submit_handoff(uuid,uuid,uuid,uuid,jsonb,uuid,integer,integer,uuid,uuid,integer);
create function public.submit_handoff(p_source_task_id uuid,p_receiver_member_id uuid,p_receiver_unit_id uuid,p_manifest_id uuid,p_terms jsonb,p_next_task_id uuid,p_expected_source_version integer,p_expected_next_version integer,p_request_id uuid,p_handoff_id uuid default null,p_expected_handoff_version integer default null,p_link_asset_ids uuid[] default null)returns jsonb language plpgsql security definer set search_path='' as $$
declare source public.work_items;next_work public.work_items;h public.handoffs;m public.asset_manifests;actor uuid;payload jsonb;result jsonb;files jsonb;next_terms jsonb;link_ids uuid[];links jsonb:='[]'::jsonb;
begin
 select * into source from public.work_items where id=p_source_task_id and kind='task';actor:=app_private.synergy_actor(source.term_id);
 if source.id is null or actor is distinct from source.owner_member_id or not app_private.handoff_member(source.term_id,actor)or not public.can_access_work(source.id,'edit')then raise exception using errcode='42501',message='command_permission_denied';end if;
 perform app_private.dependency_lock(source.term_id);
 if not exists(select 1 from public.terms where id=source.term_id and state='active')then raise exception using errcode='42501',message='command_permission_denied';end if;
 if p_next_task_id is not null and not public.can_access_work(p_next_task_id,'detail')then raise exception using errcode='42501',message='command_permission_denied';end if;
 if p_handoff_id is not null then select * into h from public.handoffs where id=p_handoff_id;if not found or not app_private.handoff_sender(h)or h.source_task_id<>p_source_task_id or h.next_task_id is distinct from p_next_task_id then raise exception using errcode='42501',message='command_permission_denied';end if;end if;
 link_ids:=coalesce(p_link_asset_ids,'{}'::uuid[]);
 payload:=jsonb_build_array(p_source_task_id,p_receiver_member_id,p_receiver_unit_id,p_manifest_id,p_terms,p_next_task_id,p_expected_source_version,p_expected_next_version,p_handoff_id,p_expected_handoff_version);
 -- Unchanged payload for file-only calls, so earlier idempotency keys still replay.
 if cardinality(link_ids)>0 then payload:=payload||jsonb_build_array(to_jsonb(link_ids));end if;
 result:=app_private.begin_work_command('submit_handoff',p_request_id,payload);if result is not null then select * into h from public.handoffs where id=(result->>'handoffId')::uuid;if not app_private.handoff_sender(h)then raise exception using errcode='42501',message='command_permission_denied';end if;return result;end if;
 perform 1 from public.work_items where id in(p_source_task_id,p_next_task_id)order by id for update;
 select * into source from public.work_items where id=p_source_task_id;
 if source.owner_member_id is distinct from actor or not public.can_access_work(source.id,'edit')or source.archived_at is not null then raise exception using errcode='42501',message='command_permission_denied';end if;
 if source.version is distinct from p_expected_source_version then raise exception using errcode='40001',message='command_stale_version';end if;
 if not exists(select 1 from public.tasks where work_item_id=source.id and workflow_state='done')then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 if p_terms is null or jsonb_typeof(p_terms)<>'object'or octet_length(p_terms::text)>14000 or exists(select 1 from jsonb_object_keys(p_terms)k where k not in('output','criteria','dueOn','reason'))or exists(select 1 from jsonb_each(p_terms)e where jsonb_typeof(e.value)<>'string')
 or coalesce(length(btrim(p_terms->>'output')),0)not between 1 and 240 or coalesce(length(btrim(p_terms->>'criteria')),0)not between 1 and 8000 or coalesce(length(btrim(p_terms->>'reason')),0)not between 1 and 2000 or coalesce(p_terms->>'dueOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'or not isfinite((p_terms->>'dueOn')::date)
 or(p_handoff_id is null)<>(p_expected_handoff_version is null)or p_receiver_member_id=actor or not app_private.handoff_member(source.term_id,p_receiver_member_id,p_receiver_unit_id)
 -- Something to hand over: files, links, or both. At most 20 distinct links.
 or(p_manifest_id is null and cardinality(link_ids)=0)or cardinality(link_ids)>20 or array_position(link_ids,null)is not null or(select count(distinct x)from unnest(link_ids)x)<>cardinality(link_ids)
 then raise exception using errcode='22023',message='command_validation_failed';end if;
 if p_manifest_id is not null then
 select * into m from public.asset_manifests where id=p_manifest_id and work_item_id=source.id;
 if m.id is null or not public.can_read_manifest(m.id)or not exists(select 1 from public.asset_manifest_items where manifest_id=m.id)or exists(select 1 from public.asset_manifest_items i join public.assets a on a.id=i.asset_id where i.manifest_id=m.id and(a.origin_work_item_id<>source.id or a.state<>'finalized'or a.kind<>'upload'))then raise exception using errcode='42501',message='command_permission_denied';end if;
 select jsonb_agg(jsonb_build_object('assetId',a.id,'name',a.filename,'sha256',a.sha256,'size',a.size_bytes,'mime',a.mime_type)order by a.id)into files from public.asset_manifest_items i join public.assets a on a.id=i.asset_id where i.manifest_id=m.id;
 end if;
 if cardinality(link_ids)>0 then
 -- Only links already attached to this task; the title and URL are frozen into the hand-off record now.
 select coalesce(jsonb_agg(jsonb_build_object('assetId',a.id,'version',a.version,'name',a.filename,'url',a.source_url,'label',a.source_label)order by array_position(link_ids,a.id)),'[]'::jsonb)into links
 from app_private.handoff_link_candidates(source.id)a where a.id=any(link_ids);
 if jsonb_array_length(links)<>cardinality(link_ids)then raise exception using errcode='42501',message='command_permission_denied';end if;
 end if;
 if p_next_task_id is not null then
 select * into next_work from public.work_items where id=p_next_task_id and kind='task'and term_id=source.term_id;
 if next_work.id is null or next_work.id=source.id or next_work.archived_at is not null or not public.can_access_work(next_work.id,'detail')then raise exception using errcode='42501',message='command_permission_denied';end if;
 if next_work.version is distinct from p_expected_next_version then raise exception using errcode='40001',message='command_stale_version';end if;
 if not exists(select 1 from public.tasks where work_item_id=next_work.id and assignee_id=p_receiver_member_id and assigned_unit_id=p_receiver_unit_id and workflow_state='todo')or not exists(select 1 from public.task_dependencies where predecessor_task_id=source.id and successor_task_id=next_work.id and dependency_type='finish_to_start'and required and removed_at is null)then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 next_terms:=jsonb_build_object('taskId',next_work.id,'ownerId',next_work.owner_member_id,'receiverUnitId',p_receiver_unit_id,'dueOn',next_work.due_on,'dueAt',next_work.due_at);
 elsif p_expected_next_version is not null or not app_private.synergy_head(source.term_id,p_receiver_unit_id,p_receiver_member_id)then raise exception using errcode='42501',message='command_permission_denied';end if;
 if p_handoff_id is null then
 insert into public.handoffs(organization_id,term_id,source_task_id,next_task_id,sender_member_id,receiver_member_id,receiver_unit_id,created_by)values(source.organization_id,source.term_id,source.id,p_next_task_id,actor,p_receiver_member_id,p_receiver_unit_id,auth.uid())returning * into h;
 else
 select * into h from public.handoffs where id=p_handoff_id for update;
 if h.version is distinct from p_expected_handoff_version then raise exception using errcode='40001',message='command_stale_version';end if;
 if h.state not in('changes_requested','declined','cancelled')then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 update public.handoffs set current_revision=current_revision+1,version=version+1,state='proposed',receiver_member_id=p_receiver_member_id,receiver_unit_id=p_receiver_unit_id,updated_at=statement_timestamp()where id=h.id returning * into h;
 end if;
 update public.work_items set updated_at=statement_timestamp()where id=source.id returning * into source;
 insert into public.handoff_revisions(handoff_id,revision,source_version,next_version,receiver_member_id,receiver_unit_id,manifest_id,manifest_sha256,files,links,output,criteria,due_on,next_terms,reason,created_by)
 values(h.id,h.current_revision,source.version,next_work.version,p_receiver_member_id,p_receiver_unit_id,m.id,m.sha256,coalesce(files,'[]'::jsonb),links,btrim(p_terms->>'output'),btrim(p_terms->>'criteria'),(p_terms->>'dueOn')::date,next_terms,p_terms->>'reason',auth.uid());
 insert into public.handoff_decisions(handoff_id,revision,handoff_version,action,member_id,reason,actor_id)values(h.id,h.current_revision,h.version,'proposed',actor,p_terms->>'reason',auth.uid());
 return app_private.finish_handoff(source,'submit_handoff',p_request_id,payload,jsonb_build_object('handoffId',h.id,'version',h.version,'revision',h.current_revision,'state',h.state,'receiptId',null,'nextTaskId',null),'["handoff_offered"]');
end$$;

-- Same as 20261208190000, with the manifest optional when links are given; links pass straight through.
drop function public.submit_handoff_with_next_task(uuid,uuid,uuid,uuid,jsonb,integer,uuid);
create function public.submit_handoff_with_next_task(p_source_task_id uuid,p_receiver_member_id uuid,p_receiver_unit_id uuid,p_manifest_id uuid,p_terms jsonb,p_expected_source_version integer,p_request_id uuid,p_link_asset_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare source public.work_items;next_work public.work_items;actor uuid;payload jsonb;result jsonb;sid uuid;receiver_name text;expires timestamptz;edge uuid;link_ids uuid[];
begin
 select * into source from public.work_items where id=p_source_task_id and kind='task';actor:=app_private.synergy_actor(source.term_id);
 if source.id is null or actor is distinct from source.owner_member_id or not app_private.handoff_member(source.term_id,actor)or not public.can_access_work(source.id,'edit')or source.archived_at is not null
  then raise exception using errcode='42501',message='command_permission_denied';end if;
 perform app_private.dependency_lock(source.term_id);
 link_ids:=coalesce(p_link_asset_ids,'{}'::uuid[]);
 payload:=jsonb_build_array(p_source_task_id,p_receiver_member_id,p_receiver_unit_id,p_manifest_id,p_terms,p_expected_source_version);
 if cardinality(link_ids)>0 then payload:=payload||jsonb_build_array(to_jsonb(link_ids));end if;
 result:=app_private.begin_work_command('submit_handoff_with_next_task',p_request_id,payload);if result is not null then return result;end if;
 if not exists(select 1 from public.terms where id=source.term_id and state='active')then raise exception using errcode='42501',message='command_permission_denied';end if;
 if p_receiver_member_id is null or p_receiver_member_id=actor
  or not app_private.synergy_head(source.term_id,p_receiver_unit_id,p_receiver_member_id)or not app_private.handoff_member(source.term_id,p_receiver_member_id,p_receiver_unit_id)
  then raise exception using errcode='22023',message='command_validation_failed';end if;
 if not exists(select 1 from public.tasks where work_item_id=source.id and workflow_state='done')then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 if p_terms is null or jsonb_typeof(p_terms)<>'object'or coalesce(length(btrim(p_terms->>'output')),0)not between 1 and 240 or coalesce(p_terms->>'dueOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  or(p_manifest_id is null and cardinality(link_ids)=0)
  then raise exception using errcode='22023',message='command_validation_failed';end if;

 select display_name into receiver_name from public.members where id=p_receiver_member_id;
 insert into public.status_definitions(organization_id,term_id,resource_kind,stable_key,semantic_category,label)values(source.organization_id,source.term_id,'task','p10_todo','draft','To do')on conflict(term_id,resource_kind,stable_key)do nothing;
 select id into sid from public.status_definitions where term_id=source.term_id and resource_kind='task' and stable_key='p10_todo' and semantic_category='draft';
 insert into public.work_items(organization_id,term_id,kind,title,safe_summary,classification,owner_member_id,owner_display_name,lead_unit_id,status_id,due_on,original_due_on)
 values(source.organization_id,source.term_id,'task',btrim(p_terms->>'output'),left('Handed over from '||source.title,240),'ordinary',p_receiver_member_id,receiver_name,p_receiver_unit_id,sid,(p_terms->>'dueOn')::date,(p_terms->>'dueOn')::date)returning * into next_work;
 insert into public.tasks(work_item_id,organization_id,term_id,body,assignee_id,assignee_name,assigned_unit_id,task_type)
 values(next_work.id,source.organization_id,source.term_id,coalesce(nullif(btrim(p_terms->>'criteria'),''),'Handed over from another committee.'),p_receiver_member_id,receiver_name,p_receiver_unit_id,'ordinary');
 insert into public.task_revisions(work_item_id,work_version,state,assignee_id,assignee_name,assigned_unit_id,collaborators,title,due_on,due_at,body,checklist,evidence,reason,actor_id)
 select next_work.id,next_work.version,t.workflow_state,t.assignee_id,t.assignee_name,t.assigned_unit_id,'[]'::jsonb,next_work.title,next_work.due_on,next_work.due_at,t.body,t.checklist,t.completion_evidence,'Created for a hand-off',auth.uid()
 from public.tasks t where t.work_item_id=next_work.id;
 insert into public.task_dependencies(organization_id,term_id,predecessor_task_id,successor_task_id,dependency_type,required,created_by)
 values(source.organization_id,source.term_id,source.id,next_work.id,'finish_to_start',true,auth.uid())returning id into edge;
 insert into public.task_dependency_events(dependency_id,operation,reason,actor_id)values(edge,'add','Hand-off',auth.uid());
 select least((select max(ends_at) from public.term_memberships where term_id=source.term_id and member_id=actor and status='active'),
  (select(closes_on+1)::timestamp at time zone 'Asia/Manila' from public.terms where id=source.term_id))into expires;
 insert into public.record_grants(organization_id,term_id,work_item_id,member_id,grant_kind,expires_at,grantor_id)
 values(source.organization_id,source.term_id,next_work.id,actor,'read',coalesce(expires,statement_timestamp()+interval '180 days'),public.current_term_membership(source.term_id));

 result:=public.submit_handoff(p_source_task_id,p_receiver_member_id,p_receiver_unit_id,p_manifest_id,p_terms,next_work.id,p_expected_source_version,next_work.version,
  md5(p_request_id::text||':handoff')::uuid,null,null,p_link_asset_ids);
 result:=result||jsonb_build_object('createdTaskId',next_work.id);
 insert into public.idempotency_keys(actor_id,command,client_key,organization_id,term_id,payload_hash,result_reference)
 values(auth.uid(),'submit_handoff_with_next_task',p_request_id,source.organization_id,source.term_id,encode(sha256(convert_to(payload::text,'UTF8')),'hex'),result);
 return result;
end$$;

-- Fix for 20261208190000: submit_handoff_with_next_task already gives the sender a read grant on the task it
-- creates, so accepting such a hand-off hit record_grants_member_unique (23505) and could never succeed.
-- Same function as 20261025002200, with the acceptance grants skipping a grant that already exists.
create or replace function app_private.handoff_response(p_command text,p_handoff_id uuid,p_action text,p_expected_version integer,p_expected_revision integer,p_reason text,p_key uuid)returns jsonb language plpgsql security definer set search_path='' as $$
declare h public.handoffs;r public.handoff_revisions;source public.work_items;next_work public.work_items;actor uuid;payload jsonb;result jsonb;receipt public.handoff_receipts;next_result jsonb;expiry timestamptz;
begin
 select * into h from public.handoffs where id=p_handoff_id;actor:=app_private.synergy_actor(h.term_id);
 if h.id is null or not app_private.handoff_visible(h)or(p_action='cancel'and not app_private.handoff_sender(h))or(p_action<>'cancel'and(actor is distinct from h.receiver_member_id or not app_private.handoff_receiver(h)))then raise exception using errcode='42501',message='command_permission_denied';end if;
 perform app_private.dependency_lock(h.term_id);
 payload:=jsonb_build_array(p_handoff_id,p_action,p_expected_version,p_expected_revision,p_reason);result:=app_private.begin_work_command(p_command,p_key,payload);if result is not null then return result;end if;
 perform 1 from public.work_items where id in(h.source_task_id,h.next_task_id)order by id for update;
 select * into h from public.handoffs where id=p_handoff_id for update;
 if not app_private.handoff_visible(h)or(p_action='cancel'and not app_private.handoff_sender(h))or(p_action<>'cancel'and(actor is distinct from h.receiver_member_id or not app_private.handoff_receiver(h)))then raise exception using errcode='42501',message='command_permission_denied';end if;
 if h.version is distinct from p_expected_version or h.current_revision is distinct from p_expected_revision then raise exception using errcode='40001',message='command_stale_version';end if;
 if p_action is null or p_action not in('accept','decline','changes_requested','cancel')or coalesce(length(btrim(p_reason)),0)not between 1 and 2000 then raise exception using errcode='22023',message='command_validation_failed';end if;
 if h.state<>'proposed'then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 select * into source from public.work_items where id=h.source_task_id;
 select * into r from public.handoff_revisions where handoff_id=h.id and revision=h.current_revision;
 if p_action='accept' then
 if source.version<>r.source_version or source.owner_member_id<>h.sender_member_id or source.archived_at is not null or not app_private.handoff_member(h.term_id,h.sender_member_id)then raise exception using errcode='40001',message='command_stale_version';end if;
 if not exists(select 1 from public.tasks where work_item_id=source.id and workflow_state='done')then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 if h.next_task_id is not null then
 select * into next_work from public.work_items where id=h.next_task_id;
 if next_work.version is distinct from r.next_version then raise exception using errcode='40001',message='command_stale_version';end if;
 if next_work.archived_at is not null or not public.can_access_work(next_work.id,'edit')or not app_private.task_participant(next_work.id)or not exists(select 1 from public.tasks where work_item_id=next_work.id and workflow_state='todo')or not exists(select 1 from public.task_dependencies where predecessor_task_id=source.id and successor_task_id=next_work.id and dependency_type='finish_to_start'and required and removed_at is null)then raise exception using errcode='42501',message='command_permission_denied';end if;
 end if;
 end if;
 update public.handoffs set version=version+1,state=case p_action when 'accept'then 'accepted'when 'cancel'then 'cancelled'when 'decline'then 'declined'else 'changes_requested'end,updated_at=statement_timestamp()where id=h.id returning * into h;
 if p_action='accept'then
 if h.next_task_id is not null then
 next_result:=public.transition_task(h.next_task_id,jsonb_build_object('state','in_progress','reason','Explicit immutable handoff acceptance'),r.next_version,gen_random_uuid());
 select least((select ends_at from public.term_memberships where term_id=h.term_id and member_id=h.sender_member_id),(select ends_at from public.term_memberships where term_id=h.term_id and member_id=h.receiver_member_id),(select(closes_on+1)::timestamp at time zone'Asia/Manila'from public.terms where id=h.term_id))into expiry;
 insert into public.record_grants(organization_id,term_id,work_item_id,member_id,grant_kind,expires_at,grantor_id)values(h.organization_id,h.term_id,h.next_task_id,h.sender_member_id,'read',expiry,public.current_term_membership(h.term_id)),(h.organization_id,h.term_id,h.next_task_id,h.receiver_member_id,'read',expiry,public.current_term_membership(h.term_id))
 on conflict(work_item_id,member_id,grant_kind)where member_id is not null and revoked_at is null do nothing;
 end if;
 insert into public.handoff_receipts(handoff_id,revision,receiver_member_id,manifest_id,manifest_sha256,criteria,next_task_id,next_version,notes,actor_id)values(h.id,r.revision,h.receiver_member_id,r.manifest_id,r.manifest_sha256,r.criteria,h.next_task_id,(next_result->>'version')::int,p_reason,auth.uid())returning * into receipt;
 end if;
 insert into public.handoff_decisions(handoff_id,revision,handoff_version,action,member_id,reason,actor_id)values(h.id,r.revision,h.version,p_action,actor,p_reason,auth.uid());
 update public.work_items set updated_at=statement_timestamp()where id=source.id returning * into source;
 return app_private.finish_handoff(source,p_command,p_key,payload,jsonb_build_object('handoffId',h.id,'version',h.version,'revision',h.current_revision,'state',h.state,'receiptId',receipt.id,'nextTaskId',case when p_action='accept'then h.next_task_id end),jsonb_build_array('handoff_response',p_action));
end$$;

-- read_handoff: the same view plus package.links (the frozen snapshot of the current version).
alter function public.read_handoff(uuid)rename to read_handoff_before_links;
alter function public.read_handoff_before_links(uuid)set schema app_private;
create function public.read_handoff(p_handoff_id uuid)returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_set(b.base,'{package,links}',coalesce(r.links,'[]'::jsonb))
 from(select app_private.read_handoff_before_links(p_handoff_id)as base)b
 join public.handoffs h on h.id=p_handoff_id join public.handoff_revisions r on r.handoff_id=h.id and r.revision=h.current_revision
 where b.base is not null
$$;

-- Submission choices: the same, plus the working links attached to the task.
alter function public.handoff_submission_options(uuid,uuid)rename to handoff_submission_options_before_links;
alter function public.handoff_submission_options_before_links(uuid,uuid)set schema app_private;
create function public.handoff_submission_options(p_source_task_id uuid,p_handoff_id uuid default null)returns jsonb language sql stable security definer set search_path='' as $$
 select case when b.base is null then null else b.base||jsonb_build_object('links',coalesce((select jsonb_agg(jsonb_build_object('assetId',a.id,'version',a.version,'name',a.filename,'url',a.source_url,'label',a.source_label)order by a.created_at,a.id)
  from(select * from app_private.handoff_link_candidates(p_source_task_id)order by created_at,id limit 20)a),'[]'::jsonb))end
 from(select app_private.handoff_submission_options_before_links(p_source_task_id,p_handoff_id)as base)b
$$;

revoke all on function app_private.handoff_link_candidates(uuid),app_private.read_handoff_before_links(uuid),app_private.handoff_submission_options_before_links(uuid,uuid)from public,anon,authenticated,service_role;
revoke all on function public.submit_handoff(uuid,uuid,uuid,uuid,jsonb,uuid,integer,integer,uuid,uuid,integer,uuid[]),public.submit_handoff_with_next_task(uuid,uuid,uuid,uuid,jsonb,integer,uuid,uuid[]),public.read_handoff(uuid),public.handoff_submission_options(uuid,uuid)from public,anon,authenticated,service_role;
grant execute on function public.submit_handoff(uuid,uuid,uuid,uuid,jsonb,uuid,integer,integer,uuid,uuid,integer,uuid[]),public.submit_handoff_with_next_task(uuid,uuid,uuid,uuid,jsonb,integer,uuid,uuid[]),public.read_handoff(uuid),public.handoff_submission_options(uuid,uuid)to authenticated;
commit;

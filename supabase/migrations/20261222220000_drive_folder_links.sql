-- Task and publicity working links: accept every kind of Google Drive link (folders, open?id=,
-- Forms and Drawings), not only single files. The app tidies the pasted link into one of these forms
-- (supabase/functions/files/validation.ts, workingUrl), and this check mirrors it.
create or replace function app_private.working_link_url_ok(p_url text) returns boolean
language sql immutable set search_path to '' as $$
  select coalesce(length(p_url) <= 2048 and p_url ~ '^https://(drive\.google\.com/(file/d/[A-Za-z0-9_-]+/(view|edit)|drive/folders/[A-Za-z0-9_-]+|open\?id=[A-Za-z0-9_-]+)|docs\.google\.com/((document|spreadsheets|presentation|drawings)/d/[A-Za-z0-9_-]+/(edit|view)|forms/d/(e/[A-Za-z0-9_-]+/viewform|[A-Za-z0-9_-]+/(edit|viewform)))|www\.canva\.com/design/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)?/(edit|view))$', false)
$$;
revoke all on function app_private.working_link_url_ok(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_working_link(p_work_item_id uuid, p_asset_id uuid, p_url text, p_name text, p_notes text, p_label text, p_expected_version integer, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w public.work_items;a public.assets;result jsonb;payload jsonb;begin
 select * into w from public.work_items where id=p_work_item_id for update;
 if not public.can_access_work(w.id,'edit') or public.current_term_membership(w.term_id) is null or w.archived_at is not null or (w.kind not in('task','deliverable','request') or(w.kind='request' and not exists(select 1 from public.requests where work_item_id=w.id and request_type_id is not null and request_state in('draft','revision_draft')))) or not exists(select 1 from public.terms where id=w.term_id and state='active') then raise exception using errcode='42501',message='command_permission_denied';end if;
 payload:=jsonb_build_array(p_work_item_id,p_asset_id,p_url,p_name,p_notes,p_label,p_expected_version);result:=app_private.begin_work_command('save_working_link',p_request_id,payload);if result is not null then return result;end if;
 if not app_private.working_link_url_ok(p_url) or coalesce(length(btrim(p_name)),0) not between 1 and 160 or p_name ~ '[\r\n]' or coalesce(length(btrim(p_notes)),0) not between 1 and 2000 or coalesce(length(btrim(p_label)),0) not between 1 and 120 then raise exception using errcode='22023',message='command_validation_failed';end if;
 if p_asset_id is null then if w.version is distinct from p_expected_version then raise exception using errcode='PT409',message='command_stale_version';end if;
 insert into public.assets(origin_work_item_id,kind,classification,filename,source_url,access_notes,source_label,state,created_by)values(w.id,'working_link',w.classification,p_name,p_url,p_notes,p_label,'working',auth.uid())returning * into a;
 insert into public.asset_links(asset_id,work_item_id,created_by)values(a.id,w.id,auth.uid());
 else select * into a from public.assets where id=p_asset_id and origin_work_item_id=w.id and kind='working_link' for update;
 if not found then raise exception using errcode='42501',message='command_permission_denied';end if;if a.version is distinct from p_expected_version then raise exception using errcode='PT409',message='command_stale_version';end if;
 update public.assets set source_url=p_url,filename=p_name,access_notes=p_notes,source_label=p_label,version=version+1,updated_at=statement_timestamp()where id=a.id returning * into a;end if;
 return app_private.finish_work_command(w,'save_working_link',p_request_id,payload,jsonb_build_object('assetId',a.id,'version',a.version),'["working_source"]');
end$function$
;

CREATE OR REPLACE FUNCTION public.submit_publicity_request(p_work_item_id uuid, p_values jsonb, p_requested_on date, p_title text, p_payload jsonb, p_expected_version integer, p_request_id uuid, p_revision boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w public.work_items;r public.requests;v jsonb:=p_payload;manifest public.asset_manifests;rev public.request_revisions;payload jsonb;result jsonb;pub_id uuid;publish_at timestamptz;k text;begin
 w:=app_private.request_owned(p_work_item_id,true);select *into r from public.requests where work_item_id=w.id;
 if p_revision is null or not exists(select 1 from public.request_types where id=r.request_type_id and governed_kind='mcd')or r.payload_classification<>'restricted'then raise exception using errcode='55000',message='command_dependency_blocked';end if;
 payload:=jsonb_build_array(p_work_item_id,p_values,p_requested_on,p_title,p_payload,p_expected_version,p_revision);result:=app_private.begin_work_command('submit_publicity_request',p_request_id,payload);if result is not null then return result;end if;
 if w.version is distinct from p_expected_version then raise exception using errcode='PT409',message='command_stale_version';end if;
 if jsonb_typeof(v)is distinct from 'object'or octet_length(v::text)>40000 or app_private.definition_keys(v,array['caption','credits','channel','intendedUse','intendedAt','identity','checklist','evidenceMode','sourceUrl','manifestId','relatedDeliverableId','costBearing','financeRevisionId'])is distinct from true then raise exception using errcode='22023',message='command_validation_failed';end if;
 foreach k in array array['caption','credits','channel','intendedUse','identity']loop if app_private.definition_text(v->k,case when k='caption'then 20000 when k in('channel','identity')then 240 else 2000 end)is distinct from true or length(btrim(v->>k))=0 then raise exception using errcode='22023',message='command_validation_failed';end if;end loop;
 foreach k in array array['manifestId','relatedDeliverableId']loop if coalesce(v->>k,'')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'then raise exception using errcode='22023',message='command_validation_failed';end if;end loop;
 if(v->>'financeRevisionId'is not null and(v->>'financeRevisionId')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')or jsonb_typeof(v->'costBearing')is distinct from 'boolean'or v->'checklist'is distinct from '{"finalRendition":true,"copy":true,"credits":true,"identity":true,"use":true}'::jsonb or coalesce(v->>'evidenceMode','')not in('app_snapshot','exported_source')then raise exception using errcode='22023',message='command_validation_failed';end if;
 if v->>'sourceUrl'is not null and v->>'sourceUrl'<>''and not app_private.working_link_url_ok(v->>'sourceUrl')then raise exception using errcode='22023',message='command_validation_failed';end if;
 if v->>'evidenceMode'='exported_source'and coalesce(v->>'sourceUrl','')=''then raise exception using errcode='22023',message='command_validation_failed';end if;
 begin publish_at:=(v->>'intendedAt')::timestamptz;exception when others then raise exception using errcode='22023',message='command_validation_failed';end;
 if publish_at is null or not isfinite(publish_at)or not exists(select 1 from public.terms where id=w.term_id and(publish_at at time zone'Asia/Manila')::date between starts_on and closes_on)then raise exception using errcode='22023',message='command_validation_failed';end if;
 select *into manifest from public.asset_manifests where id=(v->>'manifestId')::uuid and work_item_id=w.id;
 if manifest.id is null or not exists(select 1 from public.asset_manifest_items where manifest_id=manifest.id)or exists(select 1 from public.asset_manifest_items i join public.assets a on a.id=i.asset_id where i.manifest_id=manifest.id and(a.origin_work_item_id<>w.id or a.state<>'finalized'or a.kind<>'upload'or a.mime_type not in('application/pdf','image/png','image/jpeg')))then raise exception using errcode='22023',message='command_validation_failed';end if;
 if not exists(select 1 from public.work_items where id=(v->>'relatedDeliverableId')::uuid and kind='deliverable'and term_id=w.term_id and archived_at is null and public.can_access_work(id,'detail'))then raise exception using errcode='42501',message='command_permission_denied';end if;
 if v->>'financeRevisionId'is not null and not exists(select 1 from public.finance_revisions f join public.work_items fw on fw.id=f.request_id where f.id=(v->>'financeRevisionId')::uuid and f.term_id=w.term_id and fw.owner_member_id=w.owner_member_id and public.can_access_work(fw.id,'detail'))then raise exception using errcode='42501',message='command_permission_denied';end if;
 v:=v||jsonb_build_object('intendedAt',publish_at,'sourceUrl',nullif(v->>'sourceUrl',''));
 result:=app_private.submit_request_revision(w.id,p_values,null,p_requested_on,p_title,p_expected_version,p_request_id,p_revision);select *into r from public.requests where work_item_id=w.id;select *into rev from public.request_revisions where id=r.current_revision_id;
 insert into public.publicity_reviews(request_id,term_id,request_revision_id,revision_no,manifest_id,manifest_hash,payload,payload_hash,related_deliverable_id,finance_revision_id,submitted_by)
 values(w.id,w.term_id,rev.id,rev.revision_no,manifest.id,manifest.sha256,v,encode(sha256(convert_to(jsonb_build_object('hashVersion','sha256-jsonb-v1','revisionId',rev.id,'envelopeManifestHash',rev.manifest_hash,'finalManifestHash',manifest.sha256,'payload',v)::text,'UTF8')),'hex'),(v->>'relatedDeliverableId')::uuid,(v->>'financeRevisionId')::uuid,auth.uid())returning id into pub_id;
 select *into w from public.work_items where id=w.id;return app_private.finish_work_command(w,'submit_publicity_request',p_request_id,payload,result||jsonb_build_object('publicityReviewId',pub_id),'["final_publicity_revision"]');end$function$
;

-- Plain copy for the Roles & access "Publish access changes" panel. The panel shows the `notice`
-- key of read_access_admin. Since 20261109182925_restricted_read_audit.sql the body lives in
-- app_private.p46_read_read_access_admin (public.read_access_admin is the read-audit wrapper), so
-- that delegate is replaced here. Same signature, volatility, security and keys as the definition
-- in 20261028000100_access_publication.sql; only the notice text changes.
begin;

create or replace function app_private.p46_read_read_access_admin(p_term_id uuid)returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.term_memberships;begin m:=app_private.access_editor(p_term_id);
 return app_private.read_access_inspection(p_term_id)||jsonb_build_object('mutationAvailable',true,
 'controlVersion',coalesce((select w.version from public.access_control c join public.work_items w on w.id=c.work_item_id where c.term_id=p_term_id),0),
 'roleVersions',coalesce((select jsonb_agg(jsonb_build_object('id',v.role_id,'familyId',v.family_id,'revision',v.revision,'scope',v.scope_type,'unitId',v.unit_id,'workId',v.work_id,'mine',v.publisher_id=m.id)order by v.revision)from public.access_role_versions v where v.term_id=p_term_id and(v.publisher_id=m.id or exists(select 1 from public.role_assignments own where own.role_id=v.role_id and own.term_membership_id=m.id))and(v.work_id is null or public.can_access_work(v.work_id,'detail'))),'[]'),
 'assignments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'version',a.version,'membershipId',a.term_membership_id,'roleId',a.role_id,'scope',a.scope_type,'unitId',a.unit_id,'workId',a.work_id,'from',a.effective_from,'to',a.effective_to,'state',a.status,'effective',app_private.access_lineage_current(a.id),'custodian',app_private.access_verified_custodian(a.id))order by a.id)
 from public.role_assignments a where a.term_id=p_term_id and(a.work_id is null or public.can_access_work(a.work_id,'detail'))and(a.term_membership_id=m.id or(exists(select 1 from public.role_permissions p where p.role_id=a.role_id and p.allowed_scope=a.scope_type)and not exists(select 1 from public.role_permissions p where p.role_id=a.role_id and p.allowed_scope=a.scope_type and app_private.access_ceiling_for(p_term_id,p.capability,a.scope_type,a.unit_id,a.work_id,statement_timestamp(),statement_timestamp()+interval'1 second')is null)))),'[]'),
 'nominations',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'assignmentId',n.assignment_id,'candidateId',a.term_membership_id,'expiresAt',n.expires_at,'accepted',n.accepted_at is not null)order by n.created_at desc)from public.access_custody_nominations n join public.role_assignments a on a.id=n.assignment_id where n.term_id=p_term_id and(n.nominated_by=m.id or a.term_membership_id=m.id)),'[]'),
 'history',coalesce((select jsonb_agg(jsonb_build_object('version',h.version,'action',h.action,'targetId',h.target_id,'at',h.created_at,'reason',h.reason)order by h.version desc)from public.access_changes h join public.access_control c on c.work_item_id=h.control_id where c.term_id=p_term_id and h.actor_id=auth.uid()),'[]'),
 'notice','Publishing changes what people can see and do. You''ll see who is affected before anything changes.');
end$$;

revoke all on function app_private.p46_read_read_access_admin(uuid) from public,anon,authenticated,service_role;

commit;

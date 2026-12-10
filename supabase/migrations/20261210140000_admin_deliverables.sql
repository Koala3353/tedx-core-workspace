-- Full admins manage deliverables in every committee (feature request 5456653a).
-- manage_deliverable only checked committee.manage, so a full admin (PM) who heads no committee
-- got canManage=false everywhere: every deliverable they made became a proposal they had to own,
-- the owner box was locked, and they couldn't change the owner or committee later. Tasks already
-- treat full admins as managers (20261210110000_gantt_committee_choices.sql); this matches it.
-- Every deliverable rule calls this one function: read_deliverable_authoring (canManage, owner
-- list, actions), create_deliverable, update_deliverable and transition_deliverable.
create or replace function app_private.manage_deliverable(p_term uuid, p_unit uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select p_unit is not null and (public.has_capability(p_term,'committee.manage',p_unit) or app_private.full_admin(p_term))
$function$;

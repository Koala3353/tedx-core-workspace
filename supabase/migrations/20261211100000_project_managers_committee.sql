-- "Project Managers" as a committee (Glenn's request 20c8a085), so tasks and deliverables can be
-- given to the PMs as a group from the same committee dropdowns. Built like every other delivery
-- committee: a unit, a Head and a Core position with the usual committee permissions. The PMs are
-- seated as its heads afterwards through save_tedx_seat, so the seat history records who did it.
-- PMs keep their PM leadership seat; this only adds a committee seat.
do $$
declare
  term_row public.terms;
  unit_id uuid;
  role_id uuid;
  tier text;
begin
  select * into term_row from public.terms where id = 'a43fc224-bff7-4349-b6ad-f9d755c65977';
  if not found then return; end if;
  insert into public.org_units(organization_id, term_id, code, name, delivery_committee, review_service)
    values (term_row.organization_id, term_row.id, 'PM', 'Project Managers', true, false)
    on conflict (term_id, code) do nothing;
  select id into unit_id from public.org_units where term_id = term_row.id and code = 'PM';
  foreach tier in array array['head', 'core'] loop
    insert into public.roles(organization_id, term_id, code, name, privileged)
      values (term_row.organization_id, term_row.id, 'tedx_pm_committee_' || tier,
        case tier when 'head' then 'Project Managers Head' else 'Project Managers Core' end, tier = 'head')
      on conflict (term_id, code) do nothing;
    select id into role_id from public.roles where term_id = term_row.id and code = 'tedx_pm_committee_' || tier;
    insert into app_private.tedx_positions(term_id, role_id, unit_id, tier, administrator)
      values (term_row.id, role_id, unit_id, tier, false) on conflict do nothing;
    insert into public.role_permissions(organization_id, term_id, role_id, capability, allowed_scope)
      select term_row.organization_id, term_row.id, role_id, p.capability, p.scope
      from (values ('workspace.read', 'term'), ('directory.read', 'term'), ('profile.edit_own', 'own'),
                   ('committee.manage', 'unit'), ('department.review', 'unit')) p(capability, scope)
      where tier = 'head' or p.capability in ('workspace.read', 'directory.read', 'profile.edit_own')
      on conflict do nothing;
  end loop;
end $$;

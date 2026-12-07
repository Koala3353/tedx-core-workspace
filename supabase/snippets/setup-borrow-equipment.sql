-- Set up and open the "Borrow equipment" service (stable key: borrow_equipment) for the 2026-27 term.
-- Needs migration 20261207170000_borrow_equipment_service.sql.
-- Runs as the workspace owner and only calls the public commands the admin screens use:
--   1. Organization: Logistics (LOG) becomes a receiving committee (publish_organization_change).
--   2. create_request_service: borrow_equipment, one contact, Project Managers (tedx_pm) as backup reviewers.
--   3. Service setup: received by Logistics, the Logistics head as contact, 3-day lead time (publish_process_change).
--   4. Workflow, then form (save_configuration_draft, preview_configuration, publish_configuration).
--   5. Open the service (set_request_service_open).
-- Every step checks the current state first, so running it again changes nothing.
-- Dry run: change the last line to `rollback;`. Real run: keep `commit;`.
begin;
select set_config('request.jwt.claims', '{"sub":"a59d958a-866a-4a1f-83c5-9a0806b864bd","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  term constant uuid := 'a43fc224-bff7-4349-b6ad-f9d755c65977';
  log_unit constant uuid := 'f4a62a05-acea-4ca2-8f76-3f3c54753ad5';
  service_key constant text := 'borrow_equipment';
  lead_text constant text := 'Ask at least 3 days before pickup. Logistics confirms what is available and when to pick it up.';
  reason constant text := 'Members borrow equipment from the Logistics inventory through the workspace.';
  unit jsonb; vals jsonb; impact jsonb; r jsonb; svc jsonb; cfg jsonb; draft jsonb; check_result jsonb; setup jsonb;
  type_id uuid; head uuid; kind text; target jsonb; workflow jsonb; form jsonb;
begin
  -- 1. Logistics receives requests.
  select value into unit from jsonb_array_elements(public.read_organization(term)->'units') where value->>'id' = log_unit::text;
  if unit is null then raise exception 'Logistics (%) not found in the organization', log_unit; end if;
  if not (unit->>'review')::boolean then
    vals := jsonb_build_object('id', log_unit, 'code', unit->>'code', 'name', unit->>'name', 'delivery', (unit->>'delivery')::boolean, 'review', true);
    impact := public.preview_organization_change(term, 'unit_save', vals);
    if (impact->>'blocked')::boolean then raise exception 'Logistics change blocked: %', impact->>'message'; end if;
    perform public.publish_organization_change(term, 'unit_save', vals, (impact->>'version')::integer, impact->>'fingerprint',
      'Logistics receives Borrow equipment requests.', gen_random_uuid());
    raise notice '1. Logistics now receives requests';
  else raise notice '1. Logistics already receives requests'; end if;

  -- 2. The service.
  select (value->>'id')::uuid into type_id from jsonb_array_elements(public.read_request_catalog(term)->'items') where value->>'key' = service_key;
  if type_id is null then
    r := public.create_request_service(term, service_key, 'Borrow equipment',
      'Borrow items from the Logistics inventory for an event, shoot or activity.', 1, 'tedx_pm', reason, gen_random_uuid());
    type_id := (r->>'typeId')::uuid;
    raise notice '2. Created borrow_equipment %', type_id;
  else raise notice '2. borrow_equipment already exists: %', type_id; end if;

  -- 3. Receiver, contact and lead time. The contact is the current Logistics contact (the head).
  r := public.read_process_admin(term);
  select value into svc from jsonb_array_elements(r->'services') where value->>'id' = type_id::text;
  select (value->>'id')::uuid into head from jsonb_array_elements(r->'contacts') where value->>'unitId' = log_unit::text
    order by value->>'id' = svc->>'primary' desc, value->>'name' limit 1;
  if head is null then raise exception 'Logistics has no active head or contact'; end if;
  vals := jsonb_build_object('id', type_id, 'label', svc->>'label', 'need', svc->>'need', 'unitId', log_unit, 'primary', head,
    'backup', null, 'officialUrl', null, 'leadDays', 3, 'leadText', lead_text, 'guestEligible', false, 'prefix', coalesce(svc->>'prefix', 'LOG'));
  if svc->>'unitId' is distinct from log_unit::text or svc->>'primary' is distinct from head::text or svc->>'backup' is not null
    or (svc->>'leadDays')::integer is distinct from 3 or svc->>'leadText' is distinct from lead_text or svc->>'prefix' is null then
    impact := public.preview_process_change(term, 'service', vals);
    if not (impact->>'valid')::boolean then raise exception 'Service setup invalid: %', impact->>'problem'; end if;
    perform public.publish_process_change(term, 'service', vals, (impact->>'version')::integer, impact->>'fingerprint', reason, gen_random_uuid());
    raise notice '3. Received by Logistics, contact %, lead time 3 days', head;
  else raise notice '3. Receiver, contact and lead time already set'; end if;

  -- 4. Workflow (one Logistics review by the head), then the form.
  workflow := jsonb_build_object('schemaVersion', 1, 'stages', jsonb_build_array(jsonb_build_object('key', 'review', 'label', 'Logistics review',
    'review', 'one', 'reviewers', jsonb_build_array(head), 'outcome', 'approved', 'revisionStage', 'review', 'entryFields', '[]'::jsonb, 'reminderDays', 2)));
  form := $form${"schemaVersion":1,
    "sections":[{"key":"borrow","label":"What you are borrowing"},{"key":"when","label":"When"},{"key":"about","label":"What it is for"}],
    "fields":[
      {"key":"items","section":"borrow","label":"Item name and code","help":"As listed in the inventory, for example: Extension cord (IT-012). Separate several items with commas.","type":"short_text","classification":"ordinary","required":true,"maxLength":500},
      {"key":"how_many","section":"borrow","label":"How many","help":"","type":"number","classification":"ordinary","required":true,"min":1,"max":500},
      {"key":"pickup_date","section":"when","label":"Pickup date","help":"","type":"date","classification":"ordinary","required":true},
      {"key":"return_date","section":"when","label":"Return date","help":"","type":"date","classification":"ordinary","required":true},
      {"key":"purpose","section":"about","label":"Purpose or event","help":"What the items are for, for example: Speaker rehearsal, Day 1.","type":"short_text","classification":"ordinary","required":true,"maxLength":300},
      {"key":"notes","section":"about","label":"Notes","help":"Anything Logistics should know, like where the items will be used.","type":"long_text","classification":"ordinary","required":false,"maxLength":2000}
    ]}$form$::jsonb;
  foreach kind in array array['workflow', 'form'] loop
    cfg := public.read_configuration(type_id);
    target := case kind when 'workflow' then workflow else form end;
    if cfg->(kind || 'Definition') = target then raise notice '4. % already published', kind; continue; end if;
    select value into draft from jsonb_array_elements(cfg->'drafts') where value->>'kind' = kind;
    r := public.save_configuration_draft(type_id, kind, target, (cfg->>'formVersionId')::uuid, (cfg->>'workflowVersionId')::uuid,
      coalesce((draft->>'version')::integer, 0), gen_random_uuid(), null);
    check_result := public.preview_configuration((r->>'draftId')::uuid, null);
    if not (check_result->>'valid')::boolean then raise exception '% draft invalid: %', kind, check_result->>'problem'; end if;
    perform public.publish_configuration((r->>'draftId')::uuid, (r->>'version')::integer, check_result->>'reviewHash', reason, gen_random_uuid(), null);
    raise notice '4. Published %', kind;
  end loop;

  -- 5. Open.
  setup := public.read_request_service_setup(type_id);
  if not (setup->>'open')::boolean then
    setup := public.set_request_service_open(type_id, true, reason, gen_random_uuid());
    if not (setup->>'open')::boolean then raise exception 'Service did not open: %', setup->'problems'; end if;
    raise notice '5. Opened, reviewer %', setup->>'reviewerName';
  else raise notice '5. Already open, reviewer %', setup->>'reviewerName'; end if;
end
$$;

-- What members now see in the catalog.
select value->>'key' as key, value->>'label' as label, value->>'receivingUnit' as receiving_unit, value->>'primaryContact' as contact,
  value->>'leadTimeDays' as lead_days, value->>'liveEnabled' as live, value->>'serviceReady' as ready
from jsonb_array_elements(public.read_request_catalog('a43fc224-bff7-4349-b6ad-f9d755c65977')->'items');

commit;

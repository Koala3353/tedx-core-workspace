-- New deliverable: Phase becomes a choice of the configured event phases (UX review round 10, #4).
--
-- read_process_summary returned only the active phase, so the deliverable form could not offer the
-- real list and members typed free text that never matched the phase filter. It now also returns
-- every phase of the term in sort order (title and dates only, the same fields any member already
-- sees for the active phase). Additive: clients that ignore 'phases' are unchanged.

create or replace function public.read_process_summary(p_term_id uuid)returns jsonb language plpgsql stable security definer set search_path='' as $$begin
 perform app_private.request_actor(p_term_id);
 return jsonb_build_object('phase',(select jsonb_build_object('id',id,'title',title,'startsOn',starts_on,'endsOn',ends_on)from public.event_phases where term_id=p_term_id and active),
  'phases',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'startsOn',starts_on,'endsOn',ends_on)order by sort_order,starts_on,id)from public.event_phases where term_id=p_term_id),'[]'),
  'statuses',coalesce((select jsonb_agg(jsonb_build_object('kind',resource_kind,'key',stable_key,'label',label,'semantic',semantic_category,'color',display_color,'order',display_order)order by display_order,stable_key)from public.status_definitions where term_id=p_term_id),'[]'));
end$$;

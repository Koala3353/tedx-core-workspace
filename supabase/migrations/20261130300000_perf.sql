-- Read-path indexes for the busiest RPCs.
--
-- NOT APPLIED. Written from a migration-only review (no database was queried, no EXPLAIN was run).
-- Run EXPLAIN (ANALYZE, BUFFERS) on the RPCs below before and after applying to confirm the win.
-- Index-only change: no function bodies, grants, policies or volatility are touched, so who can see
-- or do what is unchanged. Plain CREATE INDEX (not CONCURRENTLY) because migrations run in a
-- transaction; on these table sizes the brief write lock is negligible.
--
-- Most of the measured latency comes from per-row access-check functions (can_access_work,
-- has_capability, read_task) and per-read audit inserts, not from missing indexes; see the review
-- notes for the function-body changes that would matter more.
--
-- Why each index exists:
--   work_items_term_kind_perf_idx      calendar_rows (read_calendar), read_tasks, read_overview and
--                                      read_organization all scan "term_id = $1 and archived_at is null"
--                                      (calendar adds kind in (...)). Every existing work_items index leads
--                                      with organization_id, which these reads never filter on, and
--                                      work_reference_backfill_order is partial on kind in ('task',
--                                      'deliverable'), which those queries do not repeat, so it cannot be used.
--   record_grants_work_item_perf_idx   can_access_work's last step and the read_tasks 'watching' view look
--                                      up grants by work_item_id alone. The existing work_item_id indexes are
--                                      partial on revoked_at is null, which the callers don't state (the check
--                                      sits inside work_grant_matches), so the planner cannot use them.
--   publicity_reviews_request_perf_idx notification_row (read_notification_groups / read_notifications)
--                                      tests "exists (... publicity_reviews where request_id = $1)" for every
--                                      request notification; the only index on request_id leads with term_id.

create index if not exists work_items_term_kind_perf_idx
  on public.work_items (term_id, kind)
  where archived_at is null;

create index if not exists record_grants_work_item_perf_idx
  on public.record_grants (work_item_id);

create index if not exists publicity_reviews_request_perf_idx
  on public.publicity_reviews (request_id);

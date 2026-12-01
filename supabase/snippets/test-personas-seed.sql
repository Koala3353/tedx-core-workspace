-- Test personas with mock data, for trying the UI as each role. NOT a migration: run once by hand in the
-- Supabase SQL editor (as the postgres role, which bypasses RLS like the migrations do).
-- Undo with supabase/snippets/test-personas-cleanup.sql. Read supabase/snippets/test-personas-README.md first.
--
-- What it does, in one transaction (any failure rolls everything back):
--   * creates schema test_fixtures and the ledger test_fixtures.test_fixture_rows, which records every row
--     this script creates (kind 'row' = cleanup removes or retires it; 'immutable' / 'system' = rows the
--     database creates or protects that can never be deleted, listed so you know they exist). The ledger is
--     deliberately NOT in public or app_private: app_private.disposition_catalog_current() requires every
--     table there to be registered for privacy disposition, and later migrations check it.
--   * 8 people on the current term's roster, invited the same way add_roster_members does (no welcome email
--     is queued), each signing in with an email code sent to keene.xander.brigado+<tag>@student.ateneo.edu.
--     Committee positions are seated with the roster's own helper, app_private.tedx_materialize_seat.
--     The test PM gets a dedicated role "Test PM (admin.configure, no roles.manage)" instead of the PM preset.
--   * 21 tasks, 5 deliverables, 6 calendar entries and 4 committee quick links, all titled "[TEST] ...".
--   * Skipped on purpose (see the README): requests/services, committee asks, announcements, notifications.
--
-- Rows are written directly (mirroring create_task / create_deliverable / save_calendar_event) because the
-- command RPCs need the assignee to be a signed-in, active member, and the personas have not signed in yet.
-- Task and deliverable history rows (task_revisions, deliverable_revisions) name the owner below as the
-- actor, because they need a real auth user; they are immutable, like every task's TASK-/DEL- reference.
--
-- Safe to run again: it refuses while fixtures from an earlier run are still live.
begin;

create schema if not exists test_fixtures;
revoke all on schema test_fixtures from public, anon, authenticated, service_role;

create table if not exists test_fixtures.test_fixture_rows (
  table_name text not null,
  row_id uuid not null,
  kind text not null default 'row' check (kind in ('row', 'immutable', 'system')),
  state text not null default 'seeded' check (state in ('seeded', 'retired')),
  note text,
  created_at timestamptz not null default statement_timestamp(),
  primary key (table_name, row_id)
);
revoke all on test_fixtures.test_fixture_rows from public, anon, authenticated, service_role;

create or replace function test_fixtures.track(p_table text, p_id uuid, p_kind text default 'row', p_note text default null)
returns void language sql set search_path = '' as $$
  insert into test_fixtures.test_fixture_rows(table_name, row_id, kind, note) values (p_table, p_id, p_kind, p_note)
  on conflict (table_name, row_id) do nothing
$$;
revoke all on function test_fixtures.track(text, uuid, text, text) from public, anon, authenticated, service_role;

do $seed$
declare
  c_org_slug constant text := 'tedx-ateneo-de-manila-u';
  c_owner_email constant text := 'keene.xander.brigado@student.ateneo.edu';  -- signed-in full admin running this
  c_alias_base constant text := 'keene.xander.brigado';                       -- personas: <base>+<tag>@student.ateneo.edu
  c_pm_role_code constant text := 'test_pm_admin_only';
  today date := (statement_timestamp() at time zone 'Asia/Manila')::date;
  term public.terms;
  ends timestamptz;
  owner_m public.members;
  owner_tm public.term_memberships;
  p record;
  d record;
  t record;
  e record;
  l record;
  problem text;
  pos app_private.tedx_positions;
  mem public.members;
  tm public.term_memberships;
  seat app_private.tedx_seats;
  pm_tm public.term_memberships;
  pm_role uuid;
  scope text;
  v_id uuid;
  unit uuid;
  v_member uuid;
  member_name text;
  due date;
  cl jsonb;
  w public.work_items;
begin
  -- 1. Refuse to run twice.
  if exists (select 1 from test_fixtures.test_fixture_rows where kind = 'row' and state = 'seeded') then
    raise exception 'Test personas are already seeded. Run supabase/snippets/test-personas-cleanup.sql first. Nothing was changed.';
  end if;

  -- 2. The current term: active, and today (Manila) inside its dates.
  select t2.* into term from public.terms t2 join public.organizations o on o.id = t2.organization_id
    where o.slug = c_org_slug and o.state = 'active' and t2.state = 'active' and today between t2.starts_on and t2.closes_on;
  if not found then
    raise exception 'No current term: % has no active term covering % (Asia/Manila). Nothing was seeded.', c_org_slug, today;
  end if;
  ends := (term.closes_on + 1)::timestamp at time zone 'Asia/Manila';  -- same membership end as add_roster_members
  perform app_private.readiness_lock(term.id);

  -- 3. The owner: approves the seats and is the actor on the immutable history rows.
  select m.* into owner_m from public.members m
    where m.organization_id = term.organization_id and m.normalized_email = c_owner_email
      and m.account_state = 'active' and m.auth_user_id is not null;
  if not found then
    raise exception 'Set c_owner_email to a signed-in member of this workspace (% not found or never signed in).', c_owner_email;
  end if;
  select x.* into owner_tm from public.term_memberships x
    where x.term_id = term.id and x.member_id = owner_m.id and x.membership_kind = 'core'
      and x.status = 'active' and x.ends_at > statement_timestamp();
  if not found then raise exception '% has no active core membership in the current term.', c_owner_email; end if;

  -- created_by/updated_by stamps and auth.uid() in helpers name the owner (transaction-local claims).
  perform set_config('request.jwt.claim.sub', owner_m.auth_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_m.auth_user_id, 'role', 'authenticated')::text, true);

  -- 4. The personas.
  create temp table fx_people (
    tag text primary key, display_name text not null, role_code text, unit_code text, member_id uuid, tm_id uuid
  ) on commit drop;
  insert into fx_people (tag, display_name, role_code, unit_code) values
    ('t-log-member',       'Test Bea (LOG member)',          'tedx_log_core',      'LOG'),
    ('t-log-member2',      'Test Carlo (LOG member)',        'tedx_log_core',      'LOG'),
    ('t-stageman-member',  'Test Dani (StageMan member)',    'tedx_stageman_core', 'STAGEMAN'),
    ('t-stageman-head',    'Test Enzo (StageMan head)',      'tedx_stageman_head', 'STAGEMAN'),
    ('t-mcd-head',         'Test Faye (MCD head)',           'tedx_mcd_head',      'MCD'),
    ('t-fin-head',         'Test Gio (FIN head)',            'tedx_fin_head',      'FIN'),
    ('t-prism-head',       'Test Hana (PRISM head)',         'tedx_prism_head',    'PRISM'),
    ('t-pm',               'Test Ivo (PM, no roles.manage)', null,                 null);

  -- 5. Preconditions, all reported at once.
  select string_agg(x, '; ') into problem from (
    select 'committee ' || c || ' missing or archived' as x from unnest(array['LOG','STAGEMAN','MCD','FIN','PRISM']) c
      where not exists (select 1 from public.org_units u where u.term_id = term.id and u.code = c and u.archived_at is null)
    union all
    select 'position ' || f.role_code || ' missing or retired' from fx_people f
      where f.role_code is not null and not exists (
        select 1 from app_private.tedx_positions tp join public.roles r on r.id = tp.role_id and r.state = 'active'
          join public.org_units u on u.id = tp.unit_id and u.archived_at is null
        where tp.term_id = term.id and r.code = f.role_code and u.code = f.unit_code)
    union all
    select 'address already on the roster: ' || m.normalized_email from public.members m join fx_people f
      on m.normalized_email = c_alias_base || '+' || f.tag || '@student.ateneo.edu'
      where m.organization_id = term.organization_id
    union all
    select 'role code ' || c_pm_role_code || ' already exists' where exists (
      select 1 from public.roles r where r.term_id = term.id and r.code = c_pm_role_code)
  ) q;
  if problem is not null then raise exception 'Cannot seed test personas: %. Nothing was changed.', problem; end if;

  for p in select x.code, x.cap from (values ('tedx_mcd_head', 'mcd.review'), ('tedx_fin_head', 'finance.review'),
      ('tedx_prism_head', 'feedback.review'), ('tedx_stageman_head', 'committee.manage')) x(code, cap)
    where not exists (select 1 from public.role_permissions rp join public.roles r on r.id = rp.role_id
      where r.term_id = term.id and r.code = x.code and rp.capability = x.cap) loop
    raise warning 'Position % does not grant % in this term; that persona will not get that inbox.', p.code, p.cap;
  end loop;

  -- 6. Members, term memberships and seats (same rows add_roster_members writes, minus the welcome email).
  for p in select * from fx_people order by tag loop
    insert into public.members (organization_id, email, display_name, account_state)
      values (term.organization_id, c_alias_base || '+' || p.tag || '@student.ateneo.edu', p.display_name, 'invited')
      returning * into mem;
    perform test_fixtures.track('public.members', mem.id, 'row', p.tag);
    insert into public.term_memberships (organization_id, term_id, member_id, membership_kind, status, joined_at, ends_at)
      values (term.organization_id, term.id, mem.id, 'core', 'active', statement_timestamp(), ends)
      returning * into tm;
    perform test_fixtures.track('public.term_memberships', tm.id, 'row', p.tag);
    update fx_people set member_id = mem.id, tm_id = tm.id where tag = p.tag;

    if p.role_code is not null then
      select tp.* into pos from app_private.tedx_positions tp join public.roles r on r.id = tp.role_id
        where tp.term_id = term.id and r.code = p.role_code;
      insert into app_private.tedx_seats (term_id, membership_id, role_id, starts_at, ends_at)
        values (term.id, tm.id, pos.role_id, tm.joined_at, tm.ends_at) returning * into seat;
      seat := app_private.tedx_materialize_seat(seat, pos, owner_tm);  -- unit deployment + one grant per scope
      insert into app_private.tedx_seat_history (seat_id, version, actor_id, reason, before_value, after_value)
        values (seat.id, seat.version, owner_tm.id, 'Test persona (test-personas-seed.sql)', null, to_jsonb(seat));
      perform test_fixtures.track('app_private.tedx_seats', seat.id, 'row', p.tag);
      perform test_fixtures.track('app_private.tedx_seat_history', seat.id, 'row', 'keyed by seat_id');
      if seat.deployment_id is not null then
        perform test_fixtures.track('public.unit_memberships', seat.deployment_id, 'row', p.tag);
      end if;
      for v_id in select g.grant_id from app_private.tedx_seat_grants g where g.seat_id = seat.id loop
        perform test_fixtures.track('public.role_assignments', v_id, 'row', p.tag);
        perform test_fixtures.track('app_private.tedx_seat_grants', v_id, 'row', 'keyed by grant_id');
      end loop;
    end if;
  end loop;

  -- 7. Test PM: admin.configure (plus the PM preset's read capabilities and reports.view) but NOT
  --    roles.manage, so it is not a "full admin". Not a roster position: it does not appear in position pickers.
  select x.* into pm_tm from public.term_memberships x where x.id = (select tm_id from fx_people where tag = 't-pm');
  insert into public.roles (organization_id, term_id, code, name, privileged)
    values (term.organization_id, term.id, c_pm_role_code, 'Test PM (admin.configure, no roles.manage)', true)
    returning roles.id into pm_role;
  perform test_fixtures.track('public.roles', pm_role, 'row', 't-pm');
  insert into public.role_permissions (organization_id, term_id, role_id, capability, allowed_scope)
    select term.organization_id, term.id, pm_role, c.cap, c.scope
    from (values ('workspace.read', 'term'), ('directory.read', 'term'), ('profile.edit_own', 'own'),
      ('reports.view', 'term'), ('admin.configure', 'term')) c(cap, scope);
  for v_id in select rp.id from public.role_permissions rp where rp.role_id = pm_role loop
    perform test_fixtures.track('public.role_permissions', v_id, 'row', 't-pm');
  end loop;
  foreach scope in array array['term', 'own'] loop
    insert into public.role_assignments (organization_id, term_id, term_membership_id, role_id, scope_type,
        effective_from, effective_to, granted_by)
      values (term.organization_id, term.id, pm_tm.id, pm_role, scope, pm_tm.joined_at, pm_tm.ends_at, owner_tm.id)
      returning role_assignments.id into v_id;
    perform test_fixtures.track('public.role_assignments', v_id, 'row', 't-pm');
  end loop;

  -- 8. Status definitions used by the work below (shared per term; created only if missing, never removed).
  insert into public.status_definitions (organization_id, term_id, resource_kind, stable_key, semantic_category, label)
    select term.organization_id, term.id, 'task', 'p10_' || s,
      case s when 'todo' then 'draft' when 'done' then 'completed' else 'active' end,
      case s when 'todo' then 'To do' else replace(s, '_', ' ') end
    from unnest(array['todo', 'in_progress', 'blocked', 'ready_for_review', 'done']) s
    on conflict (term_id, resource_kind, stable_key) do nothing;
  insert into public.status_definitions (organization_id, term_id, resource_kind, stable_key, semantic_category, label)
    values (term.organization_id, term.id, 'announcement', 'draft', 'draft', 'Draft')
    on conflict (term_id, resource_kind, stable_key) do nothing;

  create temp table fx_work (key text primary key, work_item_id uuid not null) on commit drop;

  -- 9. Deliverables (as create_deliverable writes them). D3 needs FIN review (budget work), D4 needs MCD
  --    publicity review (publicity work). The readiness trigger adds an immutable default acceptance policy.
  for d in select * from (values
    ('D1', 't-log-member', 'LOG', 'STAGEMAN', '[TEST] Event-day logistics plan',
      'Load-in, ingress/egress, transport and volunteer call times for event day.',
      'One plan every committee can follow on event day.',
      'Venue-approved load-in schedule; signed-off ingress/egress map; transport booked; call-time sheet shared.',
      'in_progress', array['operations'], 25),
    ('D2', 't-stageman-head', 'STAGEMAN', null, '[TEST] Stage and tech rider for the dry run',
      'Run of show, slide collection and AV requirements for the dry run.',
      'The dry run happens with final slides, mics and LED settings.',
      'Run-of-show v1 approved; all batch 1 slides collected; AV rider confirmed by the supplier.',
      'in_progress', array['operations'], 14),
    ('D3', 't-log-member2', 'LOG', 'FIN', '[TEST] Event-day catering budget',
      'Catering for speakers, crew and volunteers. Needs FIN review before booking.',
      'A FIN-approved catering budget and a booked caterer.',
      'Three quotations compared; per-head cost within the approved ceiling; FIN sign-off recorded.',
      'draft', array['budget'], 18),
    ('D4', 't-stageman-head', 'STAGEMAN', 'MCD', '[TEST] Stage-crew recruitment poster',
      'Poster and caption calling for event-day stage crew. Needs MCD publicity review before posting.',
      'Enough stage-crew sign-ups for the dry run and event day.',
      'Poster follows the TEDx brand kit; caption approved by MCD; posted on the official channels.',
      'in_progress', array['publicity'], 9),
    ('D5', 't-prism-head', 'PRISM', null, '[TEST] Post-TEDify feedback report',
      'Feedback form, responses and a short report for the core team.',
      'Core heads know what to keep and change before the main event.',
      'Form sent within 24 hours of TEDify; at least 40 responses; report presented at the heads sync.',
      'draft', array['operations'], 40)
  ) v(key, tag, unit_code, support_code, title, summary, outcome, criteria, state, types, due_off) loop
    select f.member_id, f.display_name into v_member, member_name from fx_people f where f.tag = d.tag;
    select u.id into unit from public.org_units u where u.term_id = term.id and u.code = d.unit_code;
    due := least(greatest(today + d.due_off, term.starts_on), term.closes_on);
    insert into public.work_items (organization_id, term_id, kind, title, safe_summary, classification, owner_member_id,
        owner_display_name, lead_unit_id, status_id, due_on, original_due_on)
      values (term.organization_id, term.id, 'deliverable', d.title, d.summary, 'ordinary', v_member, member_name, unit,
        app_private.deliverable_status(term.organization_id, term.id, d.state), due, due)
      returning * into w;
    insert into public.deliverables (work_item_id, organization_id, term_id, body, outcome, acceptance_criteria,
        workflow_state, work_types)
      values (w.id, w.organization_id, w.term_id, '', d.outcome, d.criteria, d.state, d.types);
    if d.support_code is not null then
      insert into public.deliverable_units (organization_id, term_id, work_item_id, unit_id)
        select term.organization_id, term.id, w.id, u.id from public.org_units u where u.term_id = term.id and u.code = d.support_code;
      perform test_fixtures.track('public.deliverable_units', w.id, 'row', 'keyed by work_item_id');
    end if;
    perform app_private.snapshot_deliverable(w, 'Created ' || d.state || ' (test fixture)');
    insert into fx_work values (d.key, w.id);
    perform test_fixtures.track('public.work_items', w.id, 'row', d.key);
    perform test_fixtures.track('public.deliverables', w.id, 'row', d.key);
    perform test_fixtures.track('public.work_references', w.id, 'immutable', 'DEL- number, issued by trigger');
    perform test_fixtures.track('public.deliverable_revisions', r.id, 'immutable', d.key)
      from public.deliverable_revisions r where r.work_item_id = w.id;
    perform test_fixtures.track('public.deliverable_readiness_policies', r.id, 'immutable', d.key || ' default acceptance policy')
      from public.deliverable_readiness_policies r where r.work_item_id = w.id;
    perform test_fixtures.track('app_private.readiness_default_policies', r.policy_id, 'system', d.key)
      from app_private.readiness_default_policies r where r.work_item_id = w.id;
    perform test_fixtures.track('app_private.single_admin_actions', s.id, 'system', d.key || ' readiness_default_policy audit')
      from app_private.single_admin_actions s where s.target_id = w.id and s.action = 'readiness_default_policy';
  end loop;

  -- 10. Tasks (as create_task / transition_task leave them). Due offsets are days from today (Manila):
  --     negative = overdue, 0-6 = due this week, later = coming up. Checklist items: [text, done].
  for t in select * from (values
    -- LOG
    ('T01', 't-log-member', 'LOG', 'D1', '[TEST] Confirm venue load-in schedule with the venue office',
      'Get the loading dock hours and the earliest load-in time.', 'Ask for the dock hours on the dry-run day too.',
      'in_progress', 'ordinary', -3, '[["Email the venue coordinator", true], ["Get loading dock hours", false], ["Share the schedule with StageMan", false]]'::jsonb,
      null::text, null::text, 't-log-member2'),
    ('T02', 't-log-member', 'LOG', null, '[TEST] Canvass three suppliers for lanyards and ID cards',
      'Price, lead time and minimum order for 150 lanyards.', '', 'todo', 'ordinary', 2,
      '[["Supplier A quote", false], ["Supplier B quote", false], ["Supplier C quote", false]]'::jsonb, null, null, null),
    ('T03', 't-log-member', 'LOG', 'D1', '[TEST] Draft the ingress/egress map',
      'Entrances, exits and holding areas for guests, speakers and crew.', '', 'blocked', 'ordinary', 5,
      '[["Get the final floor plan", false], ["Mark speaker holding room", false]]'::jsonb,
      'Waiting for the final floor plan from the venue office.', null, null),
    ('T04', 't-log-member2', 'LOG', null, '[TEST] Inventory check: extension cords and power strips',
      'Count what we have before buying more.', '', 'done', 'ordinary', -4,
      '[["Count extension cords", true], ["Count power strips", true], ["Update the inventory sheet", true]]'::jsonb,
      null, 'Counted 14 cords and 9 strips; the sheet is in the LOG folder.', null),
    ('T05', 't-log-member2', 'LOG', 'D1', '[TEST] Book transport for speaker pick-ups',
      'Two vans for the morning pick-ups on event day.', '', 'todo', 'ordinary', 12, '[]'::jsonb, null, null, null),
    ('T06', 't-log-member2', 'LOG', 'D1', '[TEST] Prepare the volunteer call-time sheet',
      'Call times per volunteer group, by role.', '', 'ready_for_review', 'review_required', 1,
      '[["List volunteer groups", true], ["Set call times", true]]'::jsonb, null, 'Draft sheet is ready for head review.', null),
    ('T07', 't-log-member2', 'LOG', 'D3', '[TEST] Request catering quotations',
      'Three caterers, per-head price for 120 people.', '', 'in_progress', 'ordinary', -1,
      '[["Caterer 1", true], ["Caterer 2", false], ["Caterer 3", false]]'::jsonb, null, null, null),
    -- STAGEMAN
    ('T08', 't-stageman-member', 'STAGEMAN', 'D2', '[TEST] Build the run-of-show draft for the dry run',
      'Segment order, timings and cues for the dry run.', '', 'in_progress', 'ordinary', 3,
      '[["Segment order", true], ["Timings", false], ["Light and sound cues", false]]'::jsonb, null, null, 't-stageman-head'),
    ('T09', 't-stageman-member', 'STAGEMAN', 'D2', '[TEST] Collect speaker slide decks (batch 1)',
      'Final decks from the first five speakers.', '', 'ready_for_review', 'review_required', 0,
      '[["Collect 5 decks", true], ["Check 16:9 format", true]]'::jsonb, null, 'All five decks are in the StageMan folder.', null),
    ('T10', 't-stageman-member', 'STAGEMAN', null, '[TEST] List mic and clicker needs per talk',
      'Lapel or handheld, clicker or not, per speaker.', '', 'todo', 'ordinary', 20, '[]'::jsonb, null, null, null),
    ('T11', 't-stageman-head', 'STAGEMAN', 'D2', '[TEST] Confirm LED wall resolution with the AV supplier',
      'Needed before the slide template is final.', '', 'blocked', 'ordinary', 6,
      '[["Send the slide template", true], ["Get the supplier''s confirmation", false]]'::jsonb,
      'The AV supplier has not replied since Monday.', null, null),
    ('T12', 't-stageman-head', 'STAGEMAN', null, '[TEST] Plan the TEDify rehearsal schedule',
      'Rehearsal slots per speaker for TEDify week.', '', 'todo', 'ordinary', 30, '[]'::jsonb, null, null, null),
    ('T13', 't-stageman-head', 'STAGEMAN', null, '[TEST] Stage blocking walkthrough notes',
      'Notes from the walkthrough at the venue.', '', 'done', 'ordinary', -7,
      '[["Walkthrough", true], ["Share notes", true]]'::jsonb, null, 'Notes shared in the StageMan chat.', null),
    -- MCD
    ('T14', 't-mcd-head', 'MCD', null, '[TEST] Draft the speaker reveal caption set (week 1)',
      'Three captions, one per speaker revealed this week.', '', 'in_progress', 'ordinary', 2,
      '[["Caption 1", true], ["Caption 2", false], ["Caption 3", false]]'::jsonb, null, null, null),
    ('T15', 't-mcd-head', 'MCD', null, '[TEST] Check brand kit use in the teaser posters',
      'Logo spacing, red, and the "x = independently organized event" line.', '', 'todo', 'ordinary', -2, '[]'::jsonb, null, null, null),
    -- FIN
    ('T16', 't-fin-head', 'FIN', null, '[TEST] Reconcile November petty cash',
      'Match receipts to the petty cash log.', '', 'in_progress', 'ordinary', 4,
      '[["Collect receipts", true], ["Match to log", false]]'::jsonb, null, null, null),
    ('T17', 't-fin-head', 'FIN', null, '[TEST] Update the sponsorship tracker totals',
      'Pledged vs received, per sponsor.', '', 'done', 'ordinary', -1, '[]'::jsonb, null, 'Tracker updated; totals sent to the PMs.', null),
    -- PRISM
    ('T18', 't-prism-head', 'PRISM', 'D5', '[TEST] Draft the post-TEDify feedback form',
      'Ten questions max; one free-text question.', '', 'todo', 'ordinary', 10,
      '[["Draft questions", false], ["Review with a PM", false]]'::jsonb, null, null, null),
    ('T19', 't-prism-head', 'PRISM', null, '[TEST] Tag last month''s feedback responses',
      'Tag each response by theme.', '', 'in_progress', 'ordinary', -5, '[]'::jsonb, null, null, null),
    -- PM (no committee)
    ('T20', 't-pm', null, null, '[TEST] Prepare the core-wide GA agenda',
      'Agenda and speakers for the core-wide GA.', '', 'todo', 'ordinary', 6, '[]'::jsonb, null, null, null),
    ('T21', 't-pm', null, null, '[TEST] Check committee progress before the heads sync',
      'Overdue and blocked work per committee.', '', 'in_progress', 'ordinary', 1,
      '[["Pull the overdue list", true], ["Ask heads about blocked items", false]]'::jsonb, null, null, null)
  ) v(key, tag, unit_code, parent_key, title, summary, body, state, task_type, due_off, items, blocked, evidence, collab_tag) loop
    select f.member_id, f.display_name into v_member, member_name from fx_people f where f.tag = t.tag;
    unit := (select u.id from public.org_units u where u.term_id = term.id and u.code = t.unit_code);
    due := least(greatest(today + t.due_off, term.starts_on), term.closes_on);
    cl := coalesce((select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'text', x.e->>0, 'done', (x.e->>1)::boolean) order by x.o)
      from jsonb_array_elements(t.items) with ordinality x(e, o)), '[]'::jsonb);
    insert into public.work_items (organization_id, term_id, kind, title, safe_summary, classification, owner_member_id,
        owner_display_name, lead_unit_id, parent_work_item_id, status_id, due_on, original_due_on)
      values (term.organization_id, term.id, 'task', t.title, t.summary, 'ordinary', v_member, member_name, unit,
        (select work_item_id from fx_work where key = t.parent_key),
        (select s.id from public.status_definitions s where s.term_id = term.id and s.resource_kind = 'task' and s.stable_key = 'p10_' || t.state),
        due, due)
      returning * into w;
    insert into public.tasks (work_item_id, organization_id, term_id, body, assignee_id, assignee_name, assigned_unit_id,
        workflow_state, checklist, task_type, blocked_reason, completion_evidence)
      values (w.id, w.organization_id, w.term_id, t.body, v_member, member_name, unit, t.state, cl, t.task_type, t.blocked, t.evidence);
    if t.collab_tag is not null then
      insert into public.task_collaborators (organization_id, term_id, work_item_id, member_id)
        select term.organization_id, term.id, w.id, f.member_id from fx_people f where f.tag = t.collab_tag;
      perform test_fixtures.track('public.task_collaborators', w.id, 'row', 'keyed by work_item_id');
    end if;
    -- One history row for the current version, as task_command writes (comments pin to it).
    insert into public.task_revisions (work_item_id, work_version, state, assignee_id, assignee_name, assigned_unit_id,
        collaborators, title, due_on, due_at, body, checklist, evidence, reason, actor_id)
      select w.id, w.version, k.workflow_state, k.assignee_id, k.assignee_name, k.assigned_unit_id,
        coalesce((select jsonb_agg(c.member_id::text order by c.member_id) from public.task_collaborators c where c.work_item_id = w.id), '[]'::jsonb),
        w.title, w.due_on, w.due_at, k.body, k.checklist, k.completion_evidence, 'Created (test fixture)', owner_m.auth_user_id
      from public.tasks k where k.work_item_id = w.id;
    insert into fx_work values (t.key, w.id);
    perform test_fixtures.track('public.work_items', w.id, 'row', t.key);
    perform test_fixtures.track('public.tasks', w.id, 'row', t.key);
    perform test_fixtures.track('public.task_revisions', w.id, 'immutable', t.key || ' version 1');
    perform test_fixtures.track('public.work_references', w.id, 'immutable', 'TASK- number, issued by trigger');
  end loop;

  -- 11. Calendar entries (as save_calendar_event writes them, minus the immutable version row, so they stay
  --     deletable). 'unit' entries show to that committee; 'restricted' entries show only to their owner.
  for e in select * from (values
    ('E1', 't-log-member', 'LOG', 'unit', '[TEST] LOG weekly huddle', 'Status round, blockers, next week''s errands.',
      'Online (meeting link in the LOG chat)', false, 1, time '19:00', time '20:00'),
    ('E2', 't-stageman-head', 'STAGEMAN', 'unit', '[TEST] StageMan tech run-through', 'Mics, clickers, LED wall test with slides.',
      'Venue, main hall', false, 3, time '14:00', time '17:00'),
    ('E3', 't-log-member2', null, 'restricted', '[TEST] Deadline: catering quotations to FIN', 'Send all three quotations to FIN.',
      '', true, 5, null::time, null::time),
    ('E4', 't-mcd-head', null, 'restricted', '[TEST] MCD caption review session', 'Review week 1 reveal captions.',
      'Online', false, 2, time '18:00', time '19:00'),
    ('E5', 't-fin-head', null, 'restricted', '[TEST] Deadline: petty cash cut-off', 'Last day to submit November receipts.',
      '', true, 4, null::time, null::time),
    ('E6', 't-pm', null, 'restricted', '[TEST] PM check-in with heads', 'Fifteen minutes per committee.',
      'Online', false, 6, time '20:00', time '21:00')
  ) v(key, tag, unit_code, visibility, title, description, location, all_day, day_off, start_t, end_t) loop
    select f.member_id, f.display_name into v_member, member_name from fx_people f where f.tag = e.tag;
    unit := (select u.id from public.org_units u where u.term_id = term.id and u.code = e.unit_code);
    due := least(greatest(today + e.day_off, term.starts_on), term.closes_on - 1);
    insert into public.work_items (organization_id, term_id, kind, title, classification, owner_member_id,
        owner_display_name, lead_unit_id, status_id)
      values (term.organization_id, term.id, 'announcement', 'Calendar entry', 'restricted', v_member, member_name, unit,
        (select s.id from public.status_definitions s where s.term_id = term.id and s.resource_kind = 'announcement' and s.stable_key = 'draft'))
      returning * into w;
    insert into public.announcements (work_item_id, organization_id, term_id) values (w.id, w.organization_id, w.term_id);
    insert into public.calendar_events (work_item_id, visibility, title, description, location, all_day,
        start_on, end_on, starts_at, ends_at, state)
      values (w.id, e.visibility, e.title, e.description, e.location, e.all_day,
        case when e.all_day then due end, case when e.all_day then due + 1 end,
        case when not e.all_day then (due + e.start_t) at time zone 'Asia/Manila' end,
        case when not e.all_day then (due + e.end_t) at time zone 'Asia/Manila' end,
        'confirmed');
    perform test_fixtures.track('public.work_items', w.id, 'row', e.key);
    perform test_fixtures.track('public.announcements', w.id, 'row', e.key);
    perform test_fixtures.track('public.calendar_events', w.id, 'row', e.key);
  end loop;

  -- 12. Committee quick links (StageMan's by the test head; LOG has no test head, so the owner adds them).
  for l in select * from (values
    ('STAGEMAN', 't-stageman-head', '[TEST] Run-of-show template', 'https://example.com/tedx-test/run-of-show', 'Copy this for every rehearsal.', true, 0),
    ('STAGEMAN', 't-stageman-head', '[TEST] Speaker slide drop folder', 'https://example.com/tedx-test/slides', null::text, false, 1),
    ('LOG', null, '[TEST] Supplier tracker', 'https://example.com/tedx-test/log-suppliers', 'Quotes and contacts.', true, 0),
    ('LOG', null, '[TEST] Venue floor plan', 'https://example.com/tedx-test/floor-plan', null, false, 1)
  ) v(unit_code, creator_tag, title, url, note, pinned, pos_no) loop
    v_member := coalesce((select f.tm_id from fx_people f where f.tag = l.creator_tag), owner_tm.id);
    insert into app_private.committee_links (term_id, unit_id, title, url, note, pinned, position, created_by, updated_by)
      values (term.id, (select u.id from public.org_units u where u.term_id = term.id and u.code = l.unit_code),
        l.title, l.url, l.note, l.pinned, l.pos_no, v_member, v_member)
      returning committee_links.id into v_id;
    perform test_fixtures.track('app_private.committee_links', v_id, 'row', l.unit_code);
  end loop;

  raise notice 'Seeded % tracked rows for term % (%).',
    (select count(*) from test_fixtures.test_fixture_rows where state = 'seeded'), term.label, term.id;
end;
$seed$;

drop function test_fixtures.track(text, uuid, text, text);

-- Who to sign in as, and the Preview-as-member link for each (the preview works after their first sign-in).
select m.display_name as persona, m.email as sign_in_email, coalesce(r.name, 'Test PM role (admin.configure, no roles.manage)') as position,
  tm.id as membership_id, '/member-preview?member=' || tm.id as preview_path
from test_fixtures.test_fixture_rows f
join public.members m on m.id = f.row_id
join public.term_memberships tm on tm.member_id = m.id
left join app_private.tedx_seats s on s.membership_id = tm.id and not s.revoked
left join public.roles r on r.id = s.role_id
where f.table_name = 'public.members' and f.state = 'seeded'
order by m.display_name;

commit;

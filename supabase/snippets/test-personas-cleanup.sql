-- Removes the test personas and mock data made by supabase/snippets/test-personas-seed.sql. NOT a migration:
-- run by hand in the Supabase SQL editor (as the postgres role). Safe to run again; a second run changes nothing.
--
-- Only rows listed in the ledger test_fixtures.test_fixture_rows with kind 'row' are touched. Nothing else is
-- deleted or changed, and no immutable/audit table is ever written to (audit_events, idempotency_keys,
-- task_revisions, deliverable_revisions, work_references, deliverable_readiness_policies,
-- restricted_access_events, member_view_audit, calendar_event_versions, ...).
--
-- Each tagged row is deleted when the database allows it. When it does not (an immutable or audit row points
-- at it), the row is retired instead, so it is invisible and gives no access:
--   tasks / deliverables     archived (archived_at). They can never be deleted: every task and deliverable
--                            gets an immutable TASK-/DEL- reference row the moment it is created.
--   calendar entries         deleted; if someone edited one in the app (immutable version row), cancelled + archived
--   committee links          deleted (fallback: archived)
--   seats / deployments /    deleted; if referenced by history the app wrote, revoked
--   role grants
--   test PM role             deleted; otherwise retired and its code renamed so the seed can run again
--   term memberships         deleted; otherwise revoked (task owners always end up here)
--   members                  deleted; otherwise archived, unlinked from their sign-in (auth_user_id cleared)
--                            and their address renamed to <alias>.retired-<id>@student.ateneo.edu, which blocks
--                            sign-in and frees the address for a later seed.
-- The ledger keeps one line per retired or immutable row (state 'retired' / kind 'immutable' or 'system'), so
-- what is left behind stays exact and queryable. auth.users rows created by signing in are never touched.
begin;

create temp table fx_cleanup_report (step text not null, table_name text, outcome text not null, rows integer not null default 0) on commit drop;

do $clean$
declare
  r record;
  grants uuid[];
  dep uuid;
  n integer;
begin
  if to_regclass('test_fixtures.test_fixture_rows') is null then
    insert into fx_cleanup_report(step, outcome) values ('ledger', 'test_fixtures.test_fixture_rows does not exist: nothing was seeded, nothing to clean');
    return;
  end if;

  -- Constraint triggers stay deferred on purpose: "one typed child per work item" must see the calendar entry's
  -- work item and child deleted together. Every path below leaves those checks satisfied at commit.

  -- 1. Committee quick links.
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'app_private.committee_links' and f.kind = 'row' and f.state = 'seeded' loop
    begin
      delete from app_private.committee_links where id = r.row_id;
      delete from test_fixtures.test_fixture_rows where table_name = 'app_private.committee_links' and row_id = r.row_id;
      insert into fx_cleanup_report values ('links', 'app_private.committee_links', 'deleted', 1);
    exception when others then
      update app_private.committee_links set archived_at = coalesce(archived_at, statement_timestamp()), version = version + 1
        where id = r.row_id and archived_at is null;
      update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'archived: ' || sqlerrm)
        where table_name = 'app_private.committee_links' and row_id = r.row_id;
      insert into fx_cleanup_report values ('links', 'app_private.committee_links', 'archived', 1);
    end;
  end loop;

  -- 2. Calendar entries (work item + announcement + calendar event).
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'public.calendar_events' and f.kind = 'row' and f.state = 'seeded' loop
    begin
      delete from public.calendar_events where work_item_id = r.row_id;
      delete from public.announcements where work_item_id = r.row_id;
      delete from public.work_items where id = r.row_id and kind = 'announcement';
      delete from test_fixtures.test_fixture_rows where row_id = r.row_id
        and table_name in ('public.calendar_events', 'public.announcements', 'public.work_items');
      insert into fx_cleanup_report values ('calendar', 'public.calendar_events', 'deleted', 1);
    exception when others then
      begin
        perform set_config('app.calendar_write', r.row_id::text, true);  -- the calendar spine guard's own bypass
        update public.calendar_events set state = 'cancelled' where work_item_id = r.row_id and state <> 'cancelled';
        update public.work_items set archived_at = coalesce(archived_at, statement_timestamp()) where id = r.row_id and archived_at is null;
        update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'cancelled+archived: ' || sqlerrm)
          where row_id = r.row_id and table_name in ('public.calendar_events', 'public.announcements', 'public.work_items');
        insert into fx_cleanup_report values ('calendar', 'public.calendar_events', 'cancelled + archived', 1);
      exception when others then
        insert into fx_cleanup_report values ('calendar', 'public.calendar_events', 'LEFT AS IS: ' || sqlerrm, 1);
      end;
    end;
  end loop;

  -- 3. Tasks and deliverables: drop the deletable side rows, then archive the work item.
  for r in select f.row_id, w.kind from test_fixtures.test_fixture_rows f join public.work_items w on w.id = f.row_id
      where f.table_name = 'public.work_items' and f.kind = 'row' and f.state = 'seeded' and w.kind in ('task', 'deliverable') loop
    begin
      if exists (select 1 from test_fixtures.test_fixture_rows where table_name = 'public.task_collaborators' and row_id = r.row_id and state = 'seeded') then
        begin
          delete from public.task_collaborators where work_item_id = r.row_id;
          delete from test_fixtures.test_fixture_rows where table_name = 'public.task_collaborators' and row_id = r.row_id;
        exception when others then
          update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'kept: ' || sqlerrm)
            where table_name = 'public.task_collaborators' and row_id = r.row_id;
        end;
      end if;
      if exists (select 1 from test_fixtures.test_fixture_rows where table_name = 'public.deliverable_units' and row_id = r.row_id and state = 'seeded') then
        begin
          delete from public.deliverable_units where work_item_id = r.row_id;
          delete from test_fixtures.test_fixture_rows where table_name = 'public.deliverable_units' and row_id = r.row_id;
        exception when others then
          update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'kept: ' || sqlerrm)
            where table_name = 'public.deliverable_units' and row_id = r.row_id;
        end;
      end if;
      update public.work_items set archived_at = coalesce(archived_at, statement_timestamp()) where id = r.row_id and archived_at is null;
      update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'archived (immutable TASK-/DEL- reference)')
        where row_id = r.row_id and table_name in ('public.work_items', 'public.tasks', 'public.deliverables');
      insert into fx_cleanup_report values (r.kind || 's', 'public.work_items', 'archived', 1);
    exception when others then
      insert into fx_cleanup_report values (r.kind || 's', 'public.work_items', 'LEFT AS IS: ' || sqlerrm, 1);
    end;
  end loop;

  -- 4. Seats: grants, history, seat, committee deployment.
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'app_private.tedx_seats' and f.kind = 'row' and f.state = 'seeded' loop
    select coalesce(array_agg(g.grant_id), '{}') into grants from app_private.tedx_seat_grants g where g.seat_id = r.row_id;
    select s.deployment_id into dep from app_private.tedx_seats s where s.id = r.row_id;
    begin
      delete from app_private.tedx_seat_grants where seat_id = r.row_id;
      delete from public.role_assignments where id = any(grants);
      delete from app_private.tedx_seat_history where seat_id = r.row_id;
      delete from app_private.tedx_seats where id = r.row_id;
      delete from public.unit_memberships where id = dep;
      delete from test_fixtures.test_fixture_rows where
        (table_name in ('app_private.tedx_seats', 'app_private.tedx_seat_history') and row_id = r.row_id)
        or (table_name in ('app_private.tedx_seat_grants', 'public.role_assignments') and row_id = any(grants))
        or (table_name = 'public.unit_memberships' and row_id = dep);
      insert into fx_cleanup_report values ('seats', 'app_private.tedx_seats', 'deleted', 1);
    exception when others then
      begin
        update public.role_assignments set status = 'revoked' where id = any(grants) and status = 'active';
        update public.unit_memberships set status = 'revoked' where id = dep and status = 'active';
        update app_private.tedx_seats set revoked = true, version = version + 1 where id = r.row_id and not revoked;
        update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'revoked: ' || sqlerrm) where
          (table_name in ('app_private.tedx_seats', 'app_private.tedx_seat_history') and row_id = r.row_id)
          or (table_name in ('app_private.tedx_seat_grants', 'public.role_assignments') and row_id = any(grants))
          or (table_name = 'public.unit_memberships' and row_id = dep);
        insert into fx_cleanup_report values ('seats', 'app_private.tedx_seats', 'revoked', 1);
      exception when others then
        insert into fx_cleanup_report values ('seats', 'app_private.tedx_seats', 'LEFT AS IS: ' || sqlerrm, 1);
      end;
    end;
  end loop;

  -- 5. Test PM grants (not seat-backed), then its permissions and role.
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'public.role_assignments' and f.kind = 'row' and f.state = 'seeded' loop
    begin
      delete from public.role_assignments where id = r.row_id;
      delete from test_fixtures.test_fixture_rows where table_name = 'public.role_assignments' and row_id = r.row_id;
      insert into fx_cleanup_report values ('pm role', 'public.role_assignments', 'deleted', 1);
    exception when others then
      update public.role_assignments set status = 'revoked' where id = r.row_id and status = 'active';
      update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'revoked: ' || sqlerrm)
        where table_name = 'public.role_assignments' and row_id = r.row_id;
      insert into fx_cleanup_report values ('pm role', 'public.role_assignments', 'revoked', 1);
    end;
  end loop;
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'public.roles' and f.kind = 'row' and f.state = 'seeded' loop
    begin
      delete from public.role_permissions where role_id = r.row_id
        and id in (select row_id from test_fixtures.test_fixture_rows where table_name = 'public.role_permissions');
      delete from public.roles where id = r.row_id;
      delete from test_fixtures.test_fixture_rows where (table_name = 'public.roles' and row_id = r.row_id)
        or (table_name = 'public.role_permissions' and row_id not in (select id from public.role_permissions));
      insert into fx_cleanup_report values ('pm role', 'public.roles', 'deleted', 1);
    exception when others then
      begin
        update public.roles set state = 'retired', code = left('test_pm_retired_' || replace(id::text, '-', ''), 60)
          where id = r.row_id;
        update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'retired: ' || sqlerrm)
          where (table_name = 'public.roles' and row_id = r.row_id)
            or (table_name = 'public.role_permissions' and row_id in (select id from public.role_permissions where role_id = r.row_id));
        insert into fx_cleanup_report values ('pm role', 'public.roles', 'retired', 1);
      exception when others then
        insert into fx_cleanup_report values ('pm role', 'public.roles', 'LEFT AS IS: ' || sqlerrm, 1);
      end;
    end;
  end loop;

  -- 6. Term memberships.
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'public.term_memberships' and f.kind = 'row' and f.state = 'seeded' loop
    begin
      delete from public.term_memberships where id = r.row_id;
      delete from test_fixtures.test_fixture_rows where table_name = 'public.term_memberships' and row_id = r.row_id;
      insert into fx_cleanup_report values ('people', 'public.term_memberships', 'deleted', 1);
    exception when others then
      begin
        update public.term_memberships set status = 'revoked' where id = r.row_id and status <> 'revoked';
        update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'revoked: ' || sqlerrm)
          where table_name = 'public.term_memberships' and row_id = r.row_id;
        insert into fx_cleanup_report values ('people', 'public.term_memberships', 'revoked', 1);
      exception when others then
        insert into fx_cleanup_report values ('people', 'public.term_memberships', 'LEFT AS IS: ' || sqlerrm, 1);
      end;
    end;
  end loop;

  -- 7. Members.
  for r in select f.row_id from test_fixtures.test_fixture_rows f
      where f.table_name = 'public.members' and f.kind = 'row' and f.state = 'seeded' loop
    begin
      delete from public.members where id = r.row_id;
      delete from test_fixtures.test_fixture_rows where table_name = 'public.members' and row_id = r.row_id;
      insert into fx_cleanup_report values ('people', 'public.members', 'deleted', 1);
    exception when others then
      begin
        update public.members set account_state = 'archived', auth_user_id = null,
            email = case when normalized_email like '%.retired-%' then email
              else split_part(normalized_email, '@', 1) || '.retired-' || left(id::text, 8) || '@' || split_part(normalized_email, '@', 2) end
          where id = r.row_id;
        update test_fixtures.test_fixture_rows set state = 'retired', note = concat_ws('; ', note, 'archived+renamed: ' || sqlerrm)
          where table_name = 'public.members' and row_id = r.row_id;
        insert into fx_cleanup_report values ('people', 'public.members', 'archived, sign-in unlinked, address renamed', 1);
      exception when others then
        insert into fx_cleanup_report values ('people', 'public.members', 'LEFT AS IS: ' || sqlerrm, 1);
      end;
    end;
  end loop;

  -- 8. Verification: every tagged row is either gone or retired (inactive). Must be 0.
  select count(*) into n from test_fixtures.test_fixture_rows f where f.kind = 'row' and (f.state = 'seeded' or (
       (f.table_name = 'public.members' and exists (select 1 from public.members x where x.id = f.row_id and (x.account_state <> 'archived' or x.auth_user_id is not null)))
    or (f.table_name = 'public.term_memberships' and exists (select 1 from public.term_memberships x where x.id = f.row_id and x.status <> 'revoked'))
    or (f.table_name = 'public.role_assignments' and exists (select 1 from public.role_assignments x where x.id = f.row_id and x.status = 'active'))
    or (f.table_name = 'public.unit_memberships' and exists (select 1 from public.unit_memberships x where x.id = f.row_id and x.status = 'active'))
    or (f.table_name = 'app_private.tedx_seats' and exists (select 1 from app_private.tedx_seats x where x.id = f.row_id and not x.revoked))
    or (f.table_name = 'public.roles' and exists (select 1 from public.roles x where x.id = f.row_id and x.state = 'active'))
    or (f.table_name = 'public.work_items' and exists (select 1 from public.work_items x where x.id = f.row_id and x.archived_at is null))
    or (f.table_name = 'app_private.committee_links' and exists (select 1 from app_private.committee_links x where x.id = f.row_id and x.archived_at is null))));
  insert into fx_cleanup_report values ('VERIFY', null, 'live tagged rows remaining (must be 0)', n);
  insert into fx_cleanup_report (step, table_name, outcome, rows)
    select 'left behind', f.table_name, f.kind || ' / ' || f.state, count(*) from test_fixtures.test_fixture_rows f
    group by f.table_name, f.kind, f.state;
end;
$clean$;

select step, table_name, outcome, sum(rows) as rows
from fx_cleanup_report
group by step, table_name, outcome
order by case step when 'VERIFY' then 0 when 'left behind' then 2 else 1 end, step, table_name, outcome;

commit;

-- Optional, only if you no longer need the ledger of what was left behind (it is what lets you find the
-- archived [TEST] rows exactly later). The seed recreates it when run again.
-- drop schema test_fixtures cascade;

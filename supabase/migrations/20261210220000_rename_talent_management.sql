-- Rename the TalRec committee to Talent Management (owner request, 2026-12-10, asked for by the committee's head).
-- Only the display name changes: access rules key on the code TALREC, which stays.
update public.org_units
  set name = 'Talent Management', version = version + 1, updated_at = statement_timestamp(),
      updated_by = coalesce(updated_by, created_by)
  where code = 'TALREC' and name = 'Talent Recruitment';

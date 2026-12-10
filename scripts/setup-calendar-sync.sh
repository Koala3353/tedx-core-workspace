#!/usr/bin/env bash
# One-time (and re-runnable) setup for the Core Google Calendar mirror.
# Run it yourself from the app folder:  bash scripts/setup-calendar-sync.sh
#
# Before running:
#   1. Google Cloud console (any project you control) -> APIs & Services:
#      - enable "Google Calendar API"
#      - OAuth consent screen: External, add the calendar.events.owned and calendar.calendarlist.readonly scopes,
#        and add the Google account that owns the Core calendar as a test user (or publish the app)
#      - Credentials -> Create OAuth client ID -> Web application, with this authorized redirect URI:
#          https://koala3353.github.io/tedx-core-workspace/integrations/calendar/callback
#   2. In Google Calendar, open the Core calendar's settings and copy its Calendar ID
#      (ends in @group.calendar.google.com). Its time zone must be (GMT+08:00) Manila.
#
# Needs: openssl, gh (logged in with admin access to the repository), pnpm install done,
# and `pnpm exec supabase login` done. It will:
#   1. store the OAuth client and fresh secrets as Supabase function secrets
#   2. store the worker secret in GitHub Actions and turn on the settings card in the next site build
#   3. deploy the calendar-sync function
#   4. register the Core calendar as the approved target for the active term
# The client secret is read without echo and never placed on a command line.
# Re-running replaces the encryption key, which means the custodian must press "Connect" again.
set -euo pipefail

REPO="Koala3353/tedx-core-workspace"
PROJECT_REF="wyurosneoxfqqrrvstke"

cd "$(dirname "$0")/.."

for tool in openssl gh pnpm; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Missing required tool: $tool" >&2; exit 1; }
done
gh auth status >/dev/null 2>&1 || { echo "Run 'gh auth login' first." >&2; exit 1; }

ask() { # ask VAR "Prompt" [default]
  local answer
  if [ -n "${3:-}" ]; then read -r -p "$2 [$3]: " answer; answer="${answer:-$3}"; else read -r -p "$2: " answer; fi
  printf -v "$1" '%s' "$answer"
}
email_ok() { [[ "$1" =~ ^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$ ]]; }

echo "Core Google Calendar setup for $REPO / Supabase project $PROJECT_REF"
echo

ask CLIENT_ID "OAuth client ID (ends in .apps.googleusercontent.com)"
[[ "$CLIENT_ID" =~ ^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$ ]] || { echo "That is not an OAuth client ID." >&2; exit 1; }
read -r -s -p "OAuth client secret (hidden): " CLIENT_SECRET; echo
[ -n "$CLIENT_SECRET" ] || { echo "Client secret is required." >&2; exit 1; }

ask CALENDAR_ID "Core calendar ID"
CALENDAR_ID="$(printf '%s' "$CALENDAR_ID" | tr '[:upper:]' '[:lower:]')"
[[ "$CALENDAR_ID" =~ ^[a-z0-9._-]{1,160}@group\.calendar\.google\.com$ ]] || { echo "Calendar ID must end in @group.calendar.google.com." >&2; exit 1; }
ask LABEL "Name to show in the app" "Core calendar"
[[ "$LABEL" =~ ^[A-Za-z0-9\ .,\&()-]{1,80}$ ]] || { echo "Use letters, numbers and simple punctuation for the name." >&2; exit 1; }
ask CUSTODIAN "Portal sign-in email of the person who will connect Google (the custodian)"
ask APPROVER "Portal sign-in email of a different core member approving this"
CUSTODIAN="$(printf '%s' "$CUSTODIAN" | tr '[:upper:]' '[:lower:]')"; APPROVER="$(printf '%s' "$APPROVER" | tr '[:upper:]' '[:lower:]')"
email_ok "$CUSTODIAN" && email_ok "$APPROVER" || { echo "Both emails must be valid." >&2; exit 1; }
[ "$CUSTODIAN" != "$APPROVER" ] || { echo "The approver must be a different person." >&2; exit 1; }
ask NOTE "Approval note (e.g. 'Core heads meeting 2026-12-10')" "Approved by the core"
[[ "$NOTE" =~ ^[A-Za-z0-9\ .,:/()-]{1,200}$ ]] || { echo "Keep the note to letters, numbers and simple punctuation." >&2; exit 1; }

ENCRYPTION_KEY="$(openssl rand 32 | openssl base64 -A | tr '+/' '-_' | tr -d '=')"
DISPATCH_SECRET="$(openssl rand -hex 32)"

umask 077
ENV_FILE="$(mktemp)"; SQL_FILE="$(mktemp)"
trap 'rm -f "$ENV_FILE" "$SQL_FILE"' EXIT
{
  printf 'CALENDAR_SYNC_ENABLED=true\n'
  printf 'CALENDAR_OAUTH_CLIENT_ID=%s\n' "$CLIENT_ID"
  printf 'CALENDAR_OAUTH_CLIENT_SECRET=%s\n' "$CLIENT_SECRET"
  printf 'CALENDAR_OAUTH_ENCRYPTION_KEY=%s\n' "$ENCRYPTION_KEY"
  printf 'CALENDAR_DISPATCH_SECRET=%s\n' "$DISPATCH_SECRET"
} >"$ENV_FILE"

echo
echo "Setting Supabase function secrets..."
pnpm exec supabase secrets set --project-ref "$PROJECT_REF" --env-file "$ENV_FILE" >/dev/null

echo "Setting GitHub Actions secret and build variable..."
printf '%s' "$DISPATCH_SECRET" | gh secret set CALENDAR_DISPATCH_SECRET -R "$REPO" >/dev/null
gh variable set VITE_CALENDAR_SYNC_ENABLED -R "$REPO" --body true >/dev/null

echo "Deploying calendar-sync..."
pnpm exec supabase functions deploy calendar-sync --project-ref "$PROJECT_REF" --use-api

echo "Registering the Core calendar..."
cat >"$SQL_FILE" <<SQL
insert into app_private.calendar_sync_targets(term_id,calendar_id,label,custodian_id,approved_by,approval_reference,approval_expires_at)
select t.id,'$CALENDAR_ID','$LABEL',c.id,a.id,'$NOTE',statement_timestamp()+interval '365 days'
from public.terms t
join public.term_memberships c on c.term_id=t.id and c.member_id=(select id from public.members where normalized_email='$CUSTODIAN')
join public.term_memberships a on a.term_id=t.id and a.member_id=(select id from public.members where normalized_email='$APPROVER')
where t.state='active'
on conflict (term_id) do update set label=excluded.label,approval_reference=excluded.approval_reference,
  approval_expires_at=excluded.approval_expires_at,approved_by=excluded.approved_by
returning 'registered' as result;
SQL
if ! pnpm exec supabase db query --linked --project-ref "$PROJECT_REF" -f "$SQL_FILE" | grep -q registered; then
  echo "Could not register the calendar. Check both emails belong to active core members." >&2
  echo "(The calendar ID and custodian of an existing registration cannot be changed here.)" >&2
  exit 1
fi

cat <<EOF

Done.

Next:
  1. Re-run the "Deploy to GitHub Pages" workflow (or push any commit) so the settings card appears.
  2. $CUSTODIAN signs in to the portal, opens Event -> Schedule, and presses "Connect Google Calendar",
     choosing the Google account that owns the Core calendar.
  3. Pick committee colours on the same card. Entries appear within about 15 minutes
     (or press "Send next pending change" to publish one now).
EOF

#!/usr/bin/env bash
# One-time Telegram setup for the TEDx Core Workspace.
#
# Run it yourself after @BotFather gives you the bot token. Copy the token first; the script reads it
# from the clipboard (or asks for it), so it never appears on screen or in shell history. Then it:
#   1. checks the token with Telegram,
#   2. makes the other secrets and sets them all as Supabase function secrets,
#   3. sets the bot's commands and description,
#   4. registers the webhook,
#   5. runs the Telegram sender once (this makes "Connect Telegram" appear in the app),
#   6. saves the dispatch secret to the GitHub backup workflow (if gh is signed in),
#   7. puts the dispatch secret on your clipboard for the Apps Script property TELEGRAM_DISPATCH_SECRET.
#
# Usage (from the app folder):  bash scripts/setup-telegram.sh
set -euo pipefail

PROJECT_REF="wyurosneoxfqqrrvstke"
FUNCTIONS="https://${PROJECT_REF}.supabase.co/functions/v1"
REPO="Koala3353/tedx-core-workspace"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
SB="$HERE/node_modules/.bin/supabase"
[ -x "$SB" ] || SB="npx --yes supabase"

say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$1" >&2; exit 1; }

command -v openssl >/dev/null || fail "openssl is needed."
command -v curl >/dev/null || fail "curl is needed."

say "Step 1 of 7: the bot token"
TG_TOKEN=""
if command -v pbpaste >/dev/null; then
  CLIP="$(pbpaste 2>/dev/null | tr -d '[:space:]' || true)"
  if [[ "$CLIP" =~ ^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$ ]]; then
    TG_TOKEN="$CLIP"; echo "Found a bot token on the clipboard."
  fi
  unset CLIP
fi
if [ -z "$TG_TOKEN" ]; then
  read -rs -p "Paste the BotFather token (hidden): " TG_TOKEN; echo
fi
[[ "$TG_TOKEN" =~ ^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$ ]] || fail "That doesn't look like a bot token."

ME="$(curl -sS "https://api.telegram.org/bot${TG_TOKEN}/getMe")"
echo "$ME" | grep -q '"ok":true' || fail "Telegram rejected the token. Copy it again from @BotFather."
BOT_USERNAME="$(echo "$ME" | sed -n 's/.*"username":"\([^"]*\)".*/\1/p')"
echo "Token works for @${BOT_USERNAME}."

say "Step 2 of 7: Supabase secrets"
TG_WEBHOOK="$(openssl rand -hex 32)"
TG_DISPATCH="$(openssl rand -hex 32)"
TG_KEY="$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n')"
umask 077
ENV_FILE="$(mktemp)"
trap 'rm -f "$ENV_FILE"' EXIT
{
  printf 'TELEGRAM_BOT_TOKEN=%s\n' "$TG_TOKEN"
  printf 'TELEGRAM_WEBHOOK_SECRET=%s\n' "$TG_WEBHOOK"
  printf 'TELEGRAM_DISPATCH_SECRET=%s\n' "$TG_DISPATCH"
  printf 'TELEGRAM_BINDING_KEY=%s\n' "$TG_KEY"
  printf 'TELEGRAM_LINK_ENABLED=true\nTELEGRAM_DELIVERY_ENABLED=true\n'
} > "$ENV_FILE"
$SB secrets set --project-ref "$PROJECT_REF" --env-file "$ENV_FILE" >/dev/null
rm -f "$ENV_FILE"
echo "Six Telegram secrets saved in Supabase."

say "Step 3 of 7: bot commands and description"
curl -sS "https://api.telegram.org/bot${TG_TOKEN}/setMyCommands" \
  --data-urlencode 'commands=[{"command":"start","description":"Connect this chat or get help"},{"command":"help","description":"What this bot does and how to use it"},{"command":"stop","description":"Stop workspace alerts in this chat"}]' >/dev/null
curl -sS "https://api.telegram.org/bot${TG_TOKEN}/setMyDescription" \
  --data-urlencode "description=Reminders and updates from the TEDxAteneodeManilaU Core Workspace. Connect it from Settings in the workspace." >/dev/null
curl -sS "https://api.telegram.org/bot${TG_TOKEN}/setMyShortDescription" \
  --data-urlencode "short_description=Alerts from the TEDx Core Workspace" >/dev/null
echo "Done."

say "Step 4 of 7: webhook"
sleep 3  # give the new secrets a moment to reach the functions
HOOK="$(curl -sS "https://api.telegram.org/bot${TG_TOKEN}/setWebhook" \
  --data-urlencode "url=${FUNCTIONS}/telegram-webhook" \
  --data-urlencode "secret_token=${TG_WEBHOOK}" \
  --data-urlencode 'allowed_updates=["message","callback_query","my_chat_member"]' \
  --data-urlencode "drop_pending_updates=true")"
echo "$HOOK" | grep -q '"ok":true' || fail "setWebhook failed: $HOOK"
echo "Webhook registered."

say "Step 5 of 7: first run of the Telegram sender"
RUN="$(curl -sS -X POST -H "x-telegram-dispatch-secret: ${TG_DISPATCH}" "${FUNCTIONS}/dispatch-telegram")"
echo "$RUN" | grep -q '"bot":"ok"' && echo "Sender works. Connect Telegram now shows in Settings." \
  || echo "Sender answered: $RUN  (if it says token_rejected_or_unreachable, wait a minute and run step 5 again)"

say "Step 6 of 7: GitHub backup workflow secret"
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  printf '%s' "$TG_DISPATCH" | gh secret set TELEGRAM_DISPATCH_SECRET -R "$REPO" && echo "Saved to GitHub."
else
  echo "gh isn't signed in; skipped. (Optional backup.)"
fi

say "Step 7 of 7: Apps Script property"
if command -v pbcopy >/dev/null; then
  printf '%s' "$TG_DISPATCH" | pbcopy
  echo "The dispatch secret is on your clipboard now."
  echo "Open the Apps Script project > Project Settings > Script properties > Add property:"
  echo "  name: TELEGRAM_DISPATCH_SECRET   value: paste"
  read -r -p "Press Enter after you've saved it (this clears the clipboard)... " _
  printf '' | pbcopy
else
  echo "Add Script property TELEGRAM_DISPATCH_SECRET with this value, then clear your screen:"
  printf '%s\n' "$TG_DISPATCH"
fi

unset TG_TOKEN TG_WEBHOOK TG_DISPATCH TG_KEY ME HOOK RUN
say "All set. Bot: @${BOT_USERNAME}"
echo "Test it: in the workspace open Settings > Alerts and reminders > Connect Telegram, then Send a test message."

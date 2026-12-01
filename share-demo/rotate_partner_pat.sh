#!/usr/bin/env bash
# Issue a partner PAT with a lifetime you choose, and store it as a secret in PHARMA_HOL.SHARE_APPS. The token goes
# from Snowflake into the secret through a temporary file that is deleted on exit; it is never printed. Once issued,
# the token expires on its own date.
#   partner a (default): user PARTNER_SVC, role PARTNER_READER, secret PARTNER_PAT
#   partner b:           user PARTNER_COLLAB_SVC, role PARTNER_COLLAB, secret PARTNER_COLLAB_PAT (run sql/06_partner_b.sql first)
# Usage: share-demo/rotate_partner_pat.sh <days 1-365> <snow connection> [a|b]
set -euo pipefail

DAYS="${1:-}"
CONN="${2:-}"
PARTNER="${3:-a}"
if [[ -z "$CONN" ]] || ! [[ "$DAYS" =~ ^[0-9]+$ ]] || (( DAYS < 1 || DAYS > 365 )); then
  echo "Usage: $0 <days 1-365> <snow connection> [a|b]" >&2
  exit 1
fi
case "$PARTNER" in
  a) USER_NAME=PARTNER_SVC; ROLE_NAME=PARTNER_READER; SECRET=PARTNER_PAT; STATUS_TABLE=PARTNER_PAT_STATUS ;;
  b) USER_NAME=PARTNER_COLLAB_SVC; ROLE_NAME=PARTNER_COLLAB; SECRET=PARTNER_COLLAB_PAT; STATUS_TABLE=PARTNER_COLLAB_PAT_STATUS ;;
  *) echo "Partner must be a or b" >&2; exit 1 ;;
esac

NAME="PLAYGROUND_$(date -u +%Y%m%d%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "USE ROLE ACCOUNTADMIN; ALTER USER $USER_NAME ADD PAT $NAME ROLE_RESTRICTION = '$ROLE_NAME' DAYS_TO_EXPIRY = $DAYS COMMENT = 'Research playground, $DAYS days'" \
  > "$WORK/issued.json"

python3 "$(dirname "$0")/write_partner_secret.py" "$WORK/issued.json" "$WORK/store.sql" "$NAME" "$DAYS" "$USER_NAME" "$SECRET" "$STATUS_TABLE"

snow sql -c "$CONN" --enable-templating NONE -f "$WORK/store.sql" > /dev/null

# the engine reads the PATs when its container starts, so restart it to pick up the new token (a first install
# issues the token before the engine exists, so there is nothing to restart yet)
if snow sql -c "$CONN" --enable-templating NONE --format json -q "USE ROLE ACCOUNTADMIN; SHOW SERVICES LIKE 'PARTNER_ENGINE' IN SCHEMA PHARMA_HOL.SHARE_APPS" | grep -q '"name": "PARTNER_ENGINE"'; then
  snow sql -c "$CONN" --enable-templating NONE -q "USE ROLE ACCOUNTADMIN; ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE SUSPEND; ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE RESUME;" > /dev/null
  echo "Issued $NAME for $DAYS days as $ROLE_NAME, stored it as PHARMA_HOL.SHARE_APPS.$SECRET, and restarted the partner engine."
else
  echo "Issued $NAME for $DAYS days as $ROLE_NAME, and stored it as PHARMA_HOL.SHARE_APPS.$SECRET."
fi

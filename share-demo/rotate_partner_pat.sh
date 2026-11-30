#!/usr/bin/env bash
# Issue the partner PAT for the research playground with a lifetime you choose, and store it as
# PHARMA_HOL.SHARE_APPS.PARTNER_PAT. The token goes from Snowflake into the secret through a temporary
# file that is deleted on exit; it is never printed. Once issued, the token expires on its own date.
# Usage: share-demo/rotate_partner_pat.sh <days 1-365> [snow connection]
set -euo pipefail

DAYS="${1:-}"
CONN="${2:-pharma-test-emergency}"
if ! [[ "$DAYS" =~ ^[0-9]+$ ]] || (( DAYS < 1 || DAYS > 365 )); then
  echo "Usage: $0 <days 1-365> [snow connection]" >&2
  exit 1
fi

NAME="PLAYGROUND_$(date -u +%Y%m%d%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "USE ROLE ACCOUNTADMIN; ALTER USER PARTNER_SVC ADD PAT $NAME ROLE_RESTRICTION = 'PARTNER_READER' DAYS_TO_EXPIRY = $DAYS COMMENT = 'Research playground, $DAYS days'" \
  > "$WORK/issued.json"

python3 "$(dirname "$0")/write_partner_secret.py" "$WORK/issued.json" "$WORK/store.sql" "$NAME" "$DAYS"

snow sql -c "$CONN" --enable-templating NONE -f "$WORK/store.sql" > /dev/null

# the engine reads the PAT when its container starts, so restart it to pick up the new token
snow sql -c "$CONN" --enable-templating NONE -q "USE ROLE ACCOUNTADMIN; ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE SUSPEND; ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE RESUME;" > /dev/null

echo "Issued $NAME for $DAYS days, stored it as PHARMA_HOL.SHARE_APPS.PARTNER_PAT, and restarted the partner engine."

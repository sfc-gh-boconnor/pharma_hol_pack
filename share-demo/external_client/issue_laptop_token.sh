#!/usr/bin/env bash
# Issue a short-lived token for running the partner notebook on your own laptop, and keep it in a local file.
# It is a separate PAT on the partner's service user, so the engine's token (PARTNER_PAT / PARTNER_COLLAB_PAT) is
# untouched. The token goes from Snowflake straight into share-demo/external_client/.partner.env (mode 600, git-ignored);
# it is never printed.
#   partner a (default): user PARTNER_SVC, role PARTNER_READER
#   partner b:           user PARTNER_COLLAB_SVC, role PARTNER_COLLAB
# Usage: bash share-demo/external_client/issue_laptop_token.sh <days 1-7> <snow connection> [a|b]
# Remove it early: bash share-demo/external_client/issue_laptop_token.sh --remove <snow connection>
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$HERE/.partner.env"

if [[ "${1:-}" == "--remove" ]]; then
  CONN="${2:?Usage: $0 --remove <snow connection>}"
  [[ -f "$ENV_FILE" ]] || { echo "No laptop token on this machine."; exit 0; }
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  [[ "$TOKEN_NAME" =~ ^LAPTOP_[0-9]+$ && "$SERVICE_USER" =~ ^PARTNER_(SVC|COLLAB_SVC)$ ]] || { echo "Unexpected token file; nothing removed." >&2; exit 1; }
  snow sql -c "$CONN" --enable-templating NONE -q "USE ROLE ACCOUNTADMIN; ALTER USER $SERVICE_USER REMOVE PAT $TOKEN_NAME" > /dev/null
  rm -f "$ENV_FILE"
  echo "Removed $TOKEN_NAME from $SERVICE_USER and deleted the local token file."
  exit 0
fi

DAYS="${1:-}"
CONN="${2:-}"
PARTNER="${3:-a}"
if [[ -z "$CONN" ]] || ! [[ "$DAYS" =~ ^[0-9]+$ ]] || (( DAYS < 1 || DAYS > 7 )); then
  echo "Usage: $0 <days 1-7> <snow connection> [a|b]" >&2
  exit 1
fi
case "$PARTNER" in
  a) USER_NAME=PARTNER_SVC; ROLE_NAME=PARTNER_READER ;;
  b) USER_NAME=PARTNER_COLLAB_SVC; ROLE_NAME=PARTNER_COLLAB ;;
  *) echo "Partner must be a or b" >&2; exit 1 ;;
esac

NAME="LAPTOP_$(date -u +%Y%m%d%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "SELECT LOWER(REPLACE(CURRENT_ORGANIZATION_NAME() || '-' || CURRENT_ACCOUNT_NAME(), '_', '-')) || '.snowflakecomputing.com' AS HOST" \
  > "$WORK/host.json"
snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "USE ROLE ACCOUNTADMIN; ALTER USER $USER_NAME ADD PAT $NAME ROLE_RESTRICTION = '$ROLE_NAME' DAYS_TO_EXPIRY = $DAYS COMMENT = 'Partner notebook on a laptop, $DAYS days'" \
  > "$WORK/issued.json"

umask 077
python3 - "$WORK/host.json" "$WORK/issued.json" "$ENV_FILE" "$NAME" "$USER_NAME" "$ROLE_NAME" "$DAYS" <<'PY'
import json, sys
host_path, issued_path, env_path, name, user, role, days = sys.argv[1:8]

def find(node, key):
    if isinstance(node, dict):
        if key in node:
            return node[key]
        node = list(node.values())
    if isinstance(node, list):
        for v in node:
            found = find(v, key)
            if found:
                return found
    return None

host, token = find(json.load(open(host_path)), "HOST"), find(json.load(open(issued_path)), "token_secret")
if not host or not token:
    sys.exit("Snowflake didn't return the host or the token; nothing written.")
if any(c in token for c in "'\"\n $`\\"):
    sys.exit("Unexpected character in token; nothing written.")
with open(env_path, "w") as out:
    out.write(f"HORIZON_HOST={host}\nCATALOG_DB=PHARMA_HOL\nPARTNER_ROLE={role}\nSERVICE_USER={user}\n"
              f"TOKEN_NAME={name}\nTOKEN_DAYS={days}\nPARTNER_PAT={token}\n")
PY
echo "Issued $NAME for $DAYS days as $ROLE_NAME ($USER_NAME). The token is in $ENV_FILE (not printed)."

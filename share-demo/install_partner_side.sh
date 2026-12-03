#!/usr/bin/env bash
# Install the partner side of the research-sharing lab into one account: partner A and B identities, the two partner
# images (built here with your local Docker), the partner engine and console services, and their tokens.
# Run from the repo root as a connection with ACCOUNTADMIN, after the base lab is READY. Safe to run again: anything
# already in place is kept (pass --rotate to issue new tokens).
# Usage: bash share-demo/install_partner_side.sh <snow connection> [--days 1-365] [--rotate]
set -euo pipefail

CONN="${1:-}"
shift || true
DAYS=14
ROTATE=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --days) DAYS="${2:-}"; shift 2 ;;
    --rotate) ROTATE=true; shift ;;
    *) echo "Unknown option $1" >&2; exit 1 ;;
  esac
done
if [[ -z "$CONN" ]] || ! [[ "$DAYS" =~ ^[0-9]+$ ]] || (( DAYS < 1 || DAYS > 365 )); then
  echo "Usage: bash share-demo/install_partner_side.sh <snow connection> [--days 1-365] [--rotate]" >&2
  exit 1
fi

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENGINE_TAG=v11
UI_TAG=v15
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

step() { echo; echo "== $*"; }
# one value from one query (the last statement's first column of the first row); empty when the query fails
q() {
  snow sql -c "$CONN" --enable-templating NONE --format json -q "USE ROLE ACCOUNTADMIN; $1" 2>/dev/null | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if d and isinstance(d[0], list):
    d = d[-1]
print(list(d[0].values())[0] if d else "")' || true
}
# run a share-demo SQL file with this account's host and region filled in
run_sql() {
  local out="$WORK/$(basename "$1")"
  HOST="$HOST" S3="$S3" perl -pe 's/\{\{HORIZON_HOST\}\}/$ENV{HOST}/g; s/\{\{S3_REGION\}\}/$ENV{S3}/g' "$1" > "$out"
  snow sql -c "$CONN" --enable-templating NONE -f "$out" > "$WORK/last.log" 2>&1 || { cat "$WORK/last.log" >&2; echo "Failed: $1" >&2; exit 1; }
  echo "  ran $(basename "$1")"
}

step "1/8 Checking this machine and the account"
docker info > /dev/null 2>&1 || { echo "Docker is not running. Start Docker Desktop (or Colima) and run this again." >&2; exit 1; }
docker buildx version > /dev/null 2>&1 || { echo "docker buildx is missing; it comes with Docker Desktop." >&2; exit 1; }
ROLE_OK="$(q "SELECT IS_ROLE_IN_SESSION('ACCOUNTADMIN')")"
[[ "$ROLE_OK" == "true" || "$ROLE_OK" == "True" ]] || { echo "Connection $CONN can't use ACCOUNTADMIN." >&2; exit 1; }
LAB="$(q "SELECT STATUS FROM PHARMA_HOL.LAB.SETUP_SUMMARY")"
[[ "$LAB" == "READY" ]] || { echo "The base lab isn't ready (status: ${LAB:-not installed}). Install it first: bash setup/provision_account.sh $CONN --wait-all" >&2; exit 1; }
HOST="$(q "SELECT LOWER(REPLACE(CURRENT_ORGANIZATION_NAME() || '-' || CURRENT_ACCOUNT_NAME(), '_', '-')) || '.snowflakecomputing.com'")"
REGION="$(q "SELECT CURRENT_REGION()")"
[[ "$REGION" == AWS_* ]] || { echo "This lab's partner side needs an AWS account (found $REGION)." >&2; exit 1; }
S3="$(echo "${REGION#AWS_}" | tr 'A-Z_' 'a-z-')"
echo "  account host $HOST, S3 region $S3"

step "2/8 Partner identity and image repository"
run_sql "$HERE/sql/01_governance.sql"
REGISTRY="$(q "SHOW IMAGE REPOSITORIES LIKE 'PARTNER_IMAGES' IN SCHEMA PHARMA_HOL.SHARE_APPS ->> SELECT \"repository_url\" FROM \$1")"
[[ -n "$REGISTRY" ]] || { echo "Could not read the image repository URL." >&2; exit 1; }

step "3/8 Partner compute pool, network policy and egress"
run_sql "$HERE/sql/02_network_pool_egress.sql"

step "4/8 Partner images (built with your Docker; the first build downloads about 2 GB)"
has_image() { q "SHOW IMAGES IN IMAGE REPOSITORY PHARMA_HOL.SHARE_APPS.PARTNER_IMAGES ->> SELECT COUNT(*) FROM \$1 WHERE \"image_name\" = '$1' AND \"tags\" = '$2'"; }
NEED_ENGINE="$(has_image partner-engine "$ENGINE_TAG")"
NEED_UI="$(has_image partner-ui "$UI_TAG")"
if [[ "$NEED_ENGINE" == "1" && "$NEED_UI" == "1" ]]; then
  echo "  both images are already in the repository"
else
  snow spcs image-registry login -c "$CONN" > /dev/null
  if [[ "$NEED_ENGINE" != "1" ]]; then
    if crane copy "ghcr.io/sfc-gh-boconnor/partner-engine:$ENGINE_TAG" "$REGISTRY/partner-engine:$ENGINE_TAG" > /dev/null 2>&1; then
      echo "  partner-engine:$ENGINE_TAG copied from GitHub Container Registry"
    else
      echo "  GitHub copy not available; building partner-engine:$ENGINE_TAG locally"
      docker buildx build --platform linux/amd64 -t "$REGISTRY/partner-engine:$ENGINE_TAG" --push "$HERE/engine"
    fi
  fi
  if [[ "$NEED_UI" != "1" ]]; then
    docker buildx build --platform linux/amd64 -t "$REGISTRY/partner-ui:$UI_TAG" --push "$HERE/ui"
  fi
fi

step "5/8 Partner A's token"
token_ok() { q "SELECT COUNT(*) FROM PHARMA_HOL.SHARE_APPS.$1 WHERE EXPIRES_AT > DATEADD(day, 1, CURRENT_TIMESTAMP())"; }
if [[ "$ROTATE" == false && "$(token_ok PARTNER_PAT_STATUS)" == "1" ]]; then
  echo "  partner A already has a token that is valid for more than a day"
else
  bash "$HERE/rotate_partner_pat.sh" "$DAYS" "$CONN" a
fi

step "6/8 Partner engine and console"
if [[ -n "$(q "SHOW SERVICES LIKE 'PARTNER_ENGINE' IN SCHEMA PHARMA_HOL.SHARE_APPS ->> SELECT \"name\" FROM \$1")" ]]; then
  echo "  the partner engine already exists"
else
  run_sql "$HERE/sql/03_services.sql"
  run_sql "$HERE/sql/03b_engine_catalog.sql"
fi

step "7/8 Partner B (research collaborator)"
run_sql "$HERE/sql/06_partner_b.sql"
if [[ "$ROTATE" == false && "$(token_ok PARTNER_COLLAB_PAT_STATUS)" == "1" ]]; then
  echo "  partner B already has a token that is valid for more than a day"
else
  bash "$HERE/rotate_partner_pat.sh" "$DAYS" "$CONN" b
fi
if [[ "$(q "DESCRIBE SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ->> SELECT COUNT(*) FROM \$1 WHERE \"spec\" ILIKE '%partner_collab_pat%' AND \"spec\" ILIKE '%partner-engine:$ENGINE_TAG%'")" == "1" ]]; then
  echo "  the engine already carries partner B's token"
else
  run_sql "$HERE/sql/06b_engine_partner_b.sql"
fi
if [[ "$(q "DESCRIBE SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_UI ->> SELECT COUNT(*) FROM \$1 WHERE \"spec\" ILIKE '%partner-ui:$UI_TAG%'")" == "1" ]]; then
  echo "  the console already runs partner-ui:$UI_TAG"
else
  run_sql "$HERE/sql/03c_console_spec.sql"
fi

run_sql "$HERE/sql/07_engine_partner_data.sql"

step "8/8 Waiting for both services, then testing the engine"
for i in $(seq 1 60); do
  E="$(q "SHOW SERVICES LIKE 'PARTNER_ENGINE' IN SCHEMA PHARMA_HOL.SHARE_APPS ->> SELECT \"status\" FROM \$1")"
  U="$(q "SHOW SERVICES LIKE 'PARTNER_UI' IN SCHEMA PHARMA_HOL.SHARE_APPS ->> SELECT \"status\" FROM \$1")"
  echo "  engine ${E:-?}, console ${U:-?}"
  [[ "$E" == "RUNNING" && "$U" == "RUNNING" ]] && break
  (( i == 60 )) && { echo "The services did not start within 15 minutes. Check SHOW SERVICE CONTAINERS IN SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE." >&2; exit 1; }
  sleep 15
done
run_sql "$HERE/sql/05_console_link.sql"
SELFTEST="$(q "SELECT PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG('config', '')::VARCHAR")"
CONSOLE="$(q "SELECT VALUE FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_CONSOLE_URL'")"
A_EXP="$(q "SELECT TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS")"
B_EXP="$(q "SELECT TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') FROM PHARMA_HOL.SHARE_APPS.PARTNER_COLLAB_PAT_STATUS")"

echo
echo "Partner side ready."
echo "  Partner console:        $CONSOLE (sign in with your lab login)"
echo "  Partner A token expires: $A_EXP"
echo "  Partner B token expires: $B_EXP"
echo "  Catalogue test:          $(echo "$SELFTEST" | cut -c1-160)"

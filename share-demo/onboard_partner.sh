#!/usr/bin/env bash
# Onboard a new research partner: a role with only the tables you choose, a service user, a token with the lifetime you
# choose, and an access pack to send them. The token is written to a local file readable only by you; it is never printed.
# Usage: share-demo/onboard_partner.sh <PARTNER_KEY> <days 1-365> <TABLE,TABLE,...> <snow connection> [output folder]
# Example: share-demo/onboard_partner.sh CRO_NOVA101 30 STUDY,SITE,AE my_connection
set -euo pipefail

KEY="${1:-}"
DAYS="${2:-}"
TABLES="${3:-}"
CONN="${4:-}"
OUT="${5:-$HOME/partner-packs/${KEY}-$(date -u +%Y%m%d)}"
ALLOWED=" STUDY SITE DM EX AE LB BIOSAMPLE "

usage() { echo "Usage: $0 <PARTNER_KEY> <days 1-365> <TABLE,TABLE,...> <snow connection> [output folder]" >&2; exit 1; }
[[ -n "$CONN" ]] || usage
[[ "$KEY" =~ ^[A-Z][A-Z0-9_]{1,30}$ ]] || usage
[[ "$DAYS" =~ ^[0-9]+$ ]] && (( DAYS >= 1 && DAYS <= 365 )) || usage
[[ -n "$TABLES" ]] || usage
IFS=',' read -r -a TABLE_LIST <<< "$TABLES"
for t in "${TABLE_LIST[@]}"; do
  [[ "$ALLOWED" == *" $t "* ]] || { echo "Unknown table $t. Choose from:$ALLOWED" >&2; exit 1; }
done

ROLE="PARTNER_${KEY}"
USER_NAME="PARTNER_${KEY}_SVC"
TOKEN_NAME="ACCESS_$(date -u +%Y%m%d%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# 1. Role, grants, service user and network policy (no secrets in this file)
{
  echo "USE ROLE ACCOUNTADMIN;"
  echo "CREATE ROLE IF NOT EXISTS $ROLE COMMENT = 'Research partner $KEY: read only, tables $TABLES';"
  echo "GRANT USAGE, MONITOR ON DATABASE PHARMA_HOL TO ROLE $ROLE;"
  echo "GRANT USAGE, MONITOR ON SCHEMA PHARMA_HOL.RAW_DATA TO ROLE $ROLE;"
  for t in "${TABLE_LIST[@]}"; do echo "GRANT SELECT ON ICEBERG TABLE PHARMA_HOL.RAW_DATA.$t TO ROLE $ROLE;"; done
  echo "CREATE USER IF NOT EXISTS $USER_NAME TYPE = SERVICE DEFAULT_ROLE = $ROLE COMMENT = 'Research partner $KEY; no Snowflake UI login';"
  echo "GRANT ROLE $ROLE TO USER $USER_NAME;"
  echo "ALTER USER $USER_NAME SET NETWORK_POLICY = PARTNER_SVC_POLICY;"
  echo "CREATE TABLE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_REGISTRY (PARTNER VARCHAR, ROLE_NAME VARCHAR, USER_NAME VARCHAR, TABLES VARCHAR, TOKEN_NAME VARCHAR, DAYS NUMBER, ISSUED_AT TIMESTAMP_NTZ, EXPIRES_AT TIMESTAMP_NTZ);"
  echo "GRANT SELECT ON TABLE PHARMA_HOL.SHARE_APPS.PARTNER_REGISTRY TO ROLE HOL_ADMIN;"
} > "$WORK/setup.sql"
snow sql -c "$CONN" --enable-templating NONE -f "$WORK/setup.sql" > /dev/null

# 2. The token: issued with the chosen lifetime and the partner's role; Snowflake shows its secret only in this output
snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "USE ROLE ACCOUNTADMIN; ALTER USER $USER_NAME ADD PAT $TOKEN_NAME ROLE_RESTRICTION = '$ROLE' DAYS_TO_EXPIRY = $DAYS COMMENT = 'Research partner $KEY, $DAYS days'" \
  > "$WORK/issued.json"
snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "USE ROLE ACCOUNTADMIN; SHOW USER PROGRAMMATIC ACCESS TOKENS FOR USER $USER_NAME" > "$WORK/tokens.json"
HOST="$(snow sql -c "$CONN" --enable-templating NONE --format json -q \
  "SELECT LOWER(REPLACE(CURRENT_ORGANIZATION_NAME() || '-' || CURRENT_ACCOUNT_NAME(), '_', '-')) || '.snowflakecomputing.com' AS H" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["H"] if isinstance(d[0], dict) else d[-1][0]["H"])')"

# 3. The access pack (token.txt and access-pack.md, both mode 600)
PACK_INFO="$(python3 "$(dirname "$0")/write_access_pack.py" "$WORK/issued.json" "$WORK/tokens.json" "$OUT" "$KEY" "$USER_NAME" "$ROLE" "$TOKEN_NAME" "$DAYS" "$TABLES" "$HOST")"
EXPIRES="$(echo "$PACK_INFO" | sed -n 3p)"

# 4. The registry the executive demo reads (no secrets)
snow sql -c "$CONN" --enable-templating NONE -q \
  "USE ROLE ACCOUNTADMIN; DELETE FROM PHARMA_HOL.SHARE_APPS.PARTNER_REGISTRY WHERE PARTNER = '$KEY'; INSERT INTO PHARMA_HOL.SHARE_APPS.PARTNER_REGISTRY VALUES ('$KEY', '$ROLE', '$USER_NAME', '$TABLES', '$TOKEN_NAME', $DAYS, CURRENT_TIMESTAMP(), DATEADD(day, $DAYS, CURRENT_TIMESTAMP()));" > /dev/null

echo "Partner $KEY onboarded: role $ROLE, user $USER_NAME, tables $TABLES."
echo "Token $TOKEN_NAME is valid for $DAYS days, until $EXPIRES."
echo "Access pack: $OUT/access-pack.md"
echo "Token (send separately): $OUT/token.txt"
echo "Revoke early with: ALTER USER $USER_NAME REMOVE PROGRAMMATIC ACCESS TOKEN $TOKEN_NAME;"

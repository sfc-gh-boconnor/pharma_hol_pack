#!/usr/bin/env bash
# Install the partner side of the research-sharing lab into one account: partner A and B identities and tokens,
# the partner images (copied from GitHub Container Registry inside Snowflake), the partner engine and the partner's
# JupyterLab. Everything runs inside the account from the lab repository (sql/install_partner_side.sql); this
# script only starts it, so no Docker is needed. Run as a connection with ACCOUNTADMIN, after the base lab is READY.
# Safe to run again: anything already in place is kept (pass --rotate to issue new tokens).
# Usage: bash share-demo/install_partner_side.sh <snow connection> [--days 1-365] [--rotate]
set -euo pipefail

CONN="${1:-}"
shift || true
DAYS=14
ROTATE=FALSE
while [[ $# -gt 0 ]]; do
  case "$1" in
    --days) DAYS="${2:-}"; shift 2 ;;
    --rotate) ROTATE=TRUE; shift ;;
    *) echo "Unknown option $1" >&2; exit 1 ;;
  esac
done
if [[ -z "$CONN" ]] || ! [[ "$DAYS" =~ ^[0-9]+$ ]] || (( DAYS < 1 || DAYS > 365 )); then
  echo "Usage: bash share-demo/install_partner_side.sh <snow connection> [--days 1-365] [--rotate]" >&2
  exit 1
fi
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG="$(mktemp)"
trap 'rm -f "$LOG"' EXIT

echo "== Partner side: installing inside the account (images, tokens, engine, JupyterLab; about 10 minutes)"
snow sql -c "$CONN" --role ACCOUNTADMIN --enable-templating NONE -f "$HERE/sql/install_partner_side.sql" > "$LOG" 2>&1 \
  && ! grep -q "─ Error" "$LOG" || { cat "$LOG" >&2; echo "Failed: could not create INSTALL_PARTNER_SIDE" >&2; exit 1; }
snow sql -c "$CONN" --role ACCOUNTADMIN --enable-templating NONE --format json \
  -q "CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE($DAYS, $ROTATE)" > "$LOG" 2>&1 \
  || { cat "$LOG" >&2; echo "Failed: the partner install (re-run this script; it keeps what is in place)" >&2; exit 1; }
python3 -c 'import json, sys; print(list(json.load(open(sys.argv[1]))[0].values())[0])' "$LOG"

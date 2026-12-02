#!/usr/bin/env bash
# Render a Fast-forward catch-up template (setup/catchup/*.sql) to plain SQL for `snow sql -f`.
# The Lab Companion runs them with EXECUTE IMMEDIATE FROM ... USING (LAB_DB, LAB_ROLE); scripts
# that run them by hand fill the same two variables. Defaults: the standalone lab.
#   setup/tools/render_catchup.sh setup/catchup/gov1_deidentified.sql [LAB_DB] [LAB_ROLE] > out.sql
set -euo pipefail
f="$1"; db="${2:-PHARMA_HOL}"; role="${3:-HOL_PARTICIPANT}"
[[ "$db" =~ ^[A-Z0-9_]+$ && "$role" =~ ^[A-Z0-9_]+$ ]] || { echo "LAB_DB and LAB_ROLE must be identifiers" >&2; exit 2; }
sed -e "s/{{ *LAB_DB *}}/$db/g" -e "s/{{ *LAB_ROLE *}}/$role/g" "$f"

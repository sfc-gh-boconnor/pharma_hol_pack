#!/bin/bash
# End-to-end lab test: run each module's answer key on one account as an attendee would
# (HOL_PARTICIPANT, no secondary roles), in dependency order. Logs per module in $OUT.
# Usage: setup/tools/e2e_run.sh <connection> [module ...]
# Multi-user: E2E_USER=ADA.LOVELACE runs every answer key as that attendee would see it in the Lab
# Companion (rewritten for LAB_<USER> by setup/tools/scope_for_user.ts) as their role HOL_U_<USER>.
# Then the Lab Companion checks, scoped the same way:
#   node --experimental-strip-types setup/tools/scope_for_user.ts <USER> --checks > /tmp/checks.json
#   python3 setup/tools/e2e_checks.py <connection> /tmp/checks.json <user that ran this>
CONN="$1"; shift
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${E2E_OUT:-/tmp/e2e}"
mkdir -p "$OUT"
cd "$ROOT"

ROLE=HOL_PARTICIPANT
DB=PHARMA_HOL
if [[ -n "${E2E_USER:-}" ]]; then
  KEY="$(echo "$E2E_USER" | tr 'a-z' 'A-Z' | sed -E 's/[^A-Z0-9_]+/_/g; s/^_+|_+$//g')"
  ROLE="HOL_U_$KEY"; DB="LAB_$KEY"
fi
PRE="USE ROLE $ROLE; USE SECONDARY ROLES NONE; USE WAREHOUSE PHARMA_WH;"
scope() {  # standalone: as written; multi-user: the attendee's own database and role
  if [[ -n "${E2E_USER:-}" ]]; then node --experimental-strip-types setup/tools/scope_for_user.ts "$E2E_USER" --module "$1"; else cat; fi
}

# module code -> files to run, in order. P0 (the partner side) is installed by the facilitator
# (share-demo/install_partner_side.sh), so it isn't run here; GOV2, GOV3, GOV5 and DE1 need it.
files_for() {
  lc=$(echo "$1" | tr 'A-Z' 'a-z'); ls vignettes/${lc}_*/${lc}.sql 2>/dev/null
}
ORDER=(GOV1 GOV4 REG1 DA1 DA2 GOV2 GOV3 GOV5 DE1 DE2 APP2)
(( $# )) && ORDER=("$@")

for m in "${ORDER[@]}"; do
  log="$OUT/$m.log"; : > "$log"; t0=$SECONDS; errs=0
  for f in $(files_for "$m"); do
    [[ -f "$f" ]] || { echo "MISSING $f" >> "$log"; errs=$((errs+1)); continue; }
    { echo "$PRE"; bash setup/tools/render_catchup.sh "$f" "$DB" "$ROLE" | scope "$m"; } > "$OUT/$m.$(basename "$f")"
    echo "### $f" >> "$log"
    snow sql -c "$CONN" --enable-templating NONE -f "$OUT/$m.$(basename "$f")" >> "$log" 2>&1
    errs=$(grep -c "─ Error" "$log")
  done
  printf '%s\t%s\t%ss\n' "$m" "$( ((errs)) && echo "ERRORS=$errs" || echo OK)" "$((SECONDS - t0))" | tee -a "$OUT/summary.tsv"
done

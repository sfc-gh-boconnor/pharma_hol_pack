"""Export the approved research APIs per partner role to share-demo/engine/granted_apis.json.

The partner console serves this file through the engine, so the console itself never reads LAB tables.
Re-run after changing PHARMA_HOL.LAB.PARTNER_APIS:
  python3 share-demo/tools/export_granted_apis.py <snow connection>
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "share-demo/engine/granted_apis.json"
ROLES = {"a": "PARTNER_READER", "b": "PARTNER_COLLAB"}
SQL = ("SELECT PARTNER_ROLE, API_NAME, DESCRIPTION, MEASURE, BREAKDOWNS FROM PHARMA_HOL.LAB.PARTNER_APIS "
       "WHERE STATUS = 'approved' ORDER BY PARTNER_ROLE, API_NAME")


def main(conn: str) -> None:
    out = subprocess.run(["snow", "sql", "-c", conn, "--role", "HOL_ADMIN", "--format", "json", "-q", SQL],
                         check=True, capture_output=True, text=True).stdout
    rows = json.loads(out)
    if rows and isinstance(rows[0], list):
        rows = rows[-1]
    apis = {who: [] for who in ROLES}
    for r in rows:
        who = next((k for k, v in ROLES.items() if v == r["PARTNER_ROLE"]), None)
        if who is None:
            continue
        breakdowns = r["BREAKDOWNS"]
        apis[who].append({
            "api": r["API_NAME"], "description": r["DESCRIPTION"], "measure": r["MEASURE"],
            "breakdowns": json.loads(breakdowns) if isinstance(breakdowns, str) else (breakdowns or []),
        })
    OUT.write_text(json.dumps(apis, indent=2) + "\n")
    print({k: len(v) for k, v in apis.items()}, "->", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main(sys.argv[1])

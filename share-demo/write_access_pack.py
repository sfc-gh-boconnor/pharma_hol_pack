"""Write a partner access pack from a freshly issued PAT.

Reads the JSON output of ALTER USER ... ADD PAT (token) and of SHOW USER PROGRAMMATIC ACCESS TOKENS (expiry), then writes
two files in the pack folder, both readable only by you: token.txt (the secret, send it separately) and access-pack.md
(everything else the partner needs). Called by onboard_partner.sh; nothing secret is printed.
"""
import json
import os
import sys

issued_path, tokens_path, out_dir, partner, user, role, token_name, days, tables, host = sys.argv[1:11]


def find(node, key):
    if isinstance(node, dict):
        if key in node:
            return node
        for v in node.values():
            hit = find(v, key)
            if hit:
                return hit
    if isinstance(node, list):
        for v in node:
            hit = find(v, key)
            if hit:
                return hit
    return None


issued = find(json.load(open(issued_path)), "token_secret")
if not issued:
    sys.exit("No token_secret in the Snowflake output; no pack written.")
expires = "see SHOW USER PROGRAMMATIC ACCESS TOKENS"
for row in (json.load(open(tokens_path)) or [[]])[-1]:
    if isinstance(row, dict) and row.get("name") == token_name:
        expires = str(row.get("expires_at"))

os.makedirs(out_dir, mode=0o700, exist_ok=True)
token_file = os.path.join(out_dir, "token.txt")
with open(os.open(token_file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as fh:
    fh.write(issued["token_secret"] + "\n")

catalog = f"https://{host}/polaris/api/catalog"
table_list = ", ".join(f"`RAW_DATA.{t}`" for t in tables.split(","))
pack = f"""# Research data access pack: {partner}

Send this file and `token.txt` separately (for example, this file by email and the token through your secrets manager or a one-time link).

| Setting | Value |
|---|---|
| Iceberg REST catalogue | `{catalog}` |
| Token endpoint | `{catalog}/v1/oauth/tokens` |
| Warehouse | `PHARMA_HOL` |
| Namespace | `RAW_DATA` |
| Tables you can read | {table_list} |
| Role scope | `session:role:{role}` |
| Service user | `{user}` |
| Token name | `{token_name}` |
| Token valid for | {days} days, until {expires} |

## How to connect

The token is a programmatic access token. Your client exchanges it for a short-lived access token at the token endpoint; you never handle the second token.

PyIceberg:

```python
from pyiceberg.catalog.rest import RestCatalog

catalog = RestCatalog(
    "research",
    uri="{catalog}",
    warehouse="PHARMA_HOL",
    credential=PARTNER_TOKEN,          # the contents of token.txt
    scope="session:role:{role}",
)
print(catalog.list_tables("RAW_DATA"))
```

Spark 3.5 with Iceberg 1.11 (required for tables with privacy policies):

```text
spark.jars.packages = org.apache.iceberg:iceberg-spark-runtime-3.5_2.12:1.11.0,org.apache.iceberg:iceberg-aws-bundle:1.11.0
spark.sql.catalog.research = org.apache.iceberg.spark.SparkCatalog
spark.sql.catalog.research.type = rest
spark.sql.catalog.research.uri = {catalog}
spark.sql.catalog.research.warehouse = PHARMA_HOL
spark.sql.catalog.research.credential = <contents of token.txt>
spark.sql.catalog.research.scope = session:role:{role}
spark.sql.catalog.research.header.X-Iceberg-Access-Delegation = vended-credentials
```

## Terms of access

- Read only. You can't write, and you see only the tables listed above.
- Privacy controls apply on our side whichever engine you use.
- Every read is recorded in our access history.
- The token stops working on the date above. Ask us for a new one before then; we can also revoke it at any time.
- Your connections must come from the network addresses we agreed with you.
"""
pack_file = os.path.join(out_dir, "access-pack.md")
with open(os.open(pack_file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as fh:
    fh.write(pack)
print(pack_file)
print(token_file)
print(expires)

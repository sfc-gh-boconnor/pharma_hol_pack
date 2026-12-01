# Partner share demo: Iceberg tables read outside Snowflake

Simulates a research partner reading governed Iceberg tables without a Snowflake login. All data is synthetic.

## What it shows
- `PHARMA_HOL.RAW_DATA` holds Snowflake-managed Iceberg tables (SDTM-style DM, EX, AE, LB, plus STUDY, SITE, BIOSAMPLE).
- A masking policy hides `DM.BIRTH_DATE`; a row access policy limits `BIOSAMPLE` to externally consented rows.
- `PARTNER_SVC` (service user, role `PARTNER_READER`) reads through the Horizon Iceberg REST catalogue with a programmatic access token (PAT).

## Build order
Run the skill `/pharma-partner-setup` in Cortex Code Desktop (module P0), or the script it runs:

```bash
bash share-demo/install_partner_side.sh <connection> [--days 1-365] [--rotate]
```

- It needs Docker on your machine and a connection that can use ACCOUNTADMIN, after the base lab is READY.
- It reads the account's host, S3 region and image registry from the account, so the SQL files hold `{{HORIZON_HOST}}` and `{{S3_REGION}}` placeholders. Run them through the script, not directly.
- Running it again keeps what exists. It rebuilds an image only if its tag is missing, and issues a token only if the current one expires within a day (or with `--rotate`).

What it runs, in order:
1. `sql/01_governance.sql`: partner A's role, service user and the image repository. The base lab owns the policies.
2. `sql/02_network_pool_egress.sql`: the compute pool, the network policy and the egress.
3. Builds and pushes `engine/` (`partner-engine:v8`) and `ui/` (`partner-ui:v4`) to `PHARMA_HOL.SHARE_APPS.PARTNER_IMAGES`.
4. `rotate_partner_pat.sh` for partner A, then `sql/03_services.sql` and `sql/03b_engine_catalog.sql`.
5. `sql/06_partner_b.sql`, partner B's token, then `sql/06b_engine_partner_b.sql`.
6. `sql/05_console_link.sql` once both services are running, then a catalogue test.

`external_client/partner_query.py` runs the same read from a laptop.

## Observed results (test account, 2026-11-30)
- Spark 3.5 with Iceberg 1.11 in SPCS returns `BIRTH_DATE` as NULL and 1,257 of 1,800 `BIOSAMPLE` rows: policies are enforced for the partner.
- PyIceberg 0.9.1 reads unprotected tables but is denied on policy-protected tables (no scan planning support).
- From a laptop, a PAT alone lists and reads the unprotected tables.

## Caveats
- Inside SPCS, the internal Snowflake host rejects a PAT (OAuth required); the engine uses the public account host through an external access integration.
- The UI service's public endpoint redirects to a Snowflake login, so it cannot be opened by someone with no Snowflake identity.
- Use the OAuth token exchange, not the PAT as a bearer token: `POST /v1/oauth/tokens` with `grant_type=client_credentials`, `client_secret=<PAT>` and `scope=session:role:PARTNER_READER`, then call the catalogue with the access token. Sending the PAT directly returns 401 with an empty body. With the exchange, a laptop outside the partner pool gets 200 (tested 2026-11-30), so the `PARTNER_SVC` network policy, which lists only the partner pool, is not blocking that path; verify it before relying on it. The research playground still makes its calls through `PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG`, so they come from the partner side.
- The engine reads the PAT when its container starts. `rotate_partner_pat.sh <days>` issues a new token with the chosen lifetime and restarts the engine.
- Spark runs single node (`local[2]`), not a cluster.

# Partner share demo: Iceberg tables read outside Snowflake

Simulates a research partner reading governed Iceberg tables without a Snowflake login. All data is synthetic.

## What it shows
- `PHARMA_HOL.RAW_DATA` holds Snowflake-managed Iceberg tables (SDTM-style DM, EX, AE, LB, plus STUDY, SITE, BIOSAMPLE).
- A masking policy hides `DM.BIRTH_DATE`; a row access policy limits `BIOSAMPLE` to externally consented rows.
- `PARTNER_SVC` (service user, role `PARTNER_READER`) reads through the Horizon Iceberg REST catalogue with a programmatic access token (PAT).

## Build order
1. `setup/01_seed_synthetic_data.sql` then publish to Iceberg (`setup/02_publish_iceberg.sql`).
2. `sql/01_governance.sql`, then create a PAT for `PARTNER_SVC` and store it as secret `PHARMA_HOL.SHARE_APPS.PARTNER_PAT` (username and password fields).
3. `sql/02_network_pool_egress.sql`.
4. Build and push `engine/` and `ui/` to image repository `PHARMA_HOL.SHARE_APPS.PARTNER_IMAGES`, then `sql/03_services.sql`.
5. `external_client/partner_query.py` runs the same read from a laptop.

## Observed results (test account, 2026-11-30)
- Spark 3.5 with Iceberg 1.11 in SPCS returns `BIRTH_DATE` as NULL and 1,257 of 1,800 `BIOSAMPLE` rows: policies are enforced for the partner.
- PyIceberg 0.9.1 reads unprotected tables but is denied on policy-protected tables (no scan planning support).
- From a laptop, a PAT alone lists and reads the unprotected tables.

## Caveats
- Inside SPCS, the internal Snowflake host rejects a PAT (OAuth required); the engine uses the public account host through an external access integration.
- The UI service's public endpoint redirects to a Snowflake login, so it cannot be opened by someone with no Snowflake identity.
- The `PARTNER_SVC` network policy allows only the partner compute pool. Calls with the PAT from a laptop or from the Lab Companion get HTTP 401 with an empty body; calls from `PARTNER_ENGINE` succeed. The research playground therefore makes its calls through `PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG`.
- The engine reads the PAT when its container starts. `rotate_partner_pat.sh <days>` issues a new token with the chosen lifetime and restarts the engine.
- Spark runs single node (`local[2]`), not a cluster.

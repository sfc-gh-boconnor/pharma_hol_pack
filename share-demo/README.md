# Partner share demo: Iceberg tables read outside Snowflake

Simulates a research partner reading governed Iceberg tables without a Snowflake login. All data is synthetic.

## What it shows
- `PHARMA_HOL.RAW_DATA` holds Snowflake-managed Iceberg tables (SDTM-style DM, EX, AE, LB, plus STUDY, SITE, BIOSAMPLE).
- A masking policy hides `DM.BIRTH_DATE`; a row access policy limits `BIOSAMPLE` to externally consented rows.
- `PARTNER_SVC` (service user, role `PARTNER_READER`) reads through the Horizon Iceberg REST catalogue with a programmatic access token (PAT).

## Build order
Everything installs inside the account from the lab repository, so no Docker or laptop build is needed. `setup/provision_account.sh` (and so every DataOps account) schedules it: `sql/install_partner_side_task.sql` checks every 5 minutes, runs it once the base lab is READY, then suspends itself. `HOL_PARTNER_SIDE=0` leaves it out; `--with-partner-side` waits for it. To run it yourself as ACCOUNTADMIN once the base lab is READY:

```sql
EXECUTE IMMEDIATE FROM @PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/share-demo/sql/install_partner_side.sql;
CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE();          -- 14-day tokens, kept while valid
CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE(30, TRUE);  -- issue new 30-day tokens
```

or `bash share-demo/install_partner_side.sh <connection> [--days 1-365] [--rotate]`, which does the same. Running it again keeps what exists.

What `INSTALL_PARTNER_SIDE` runs, in order, with the account's host and S3 region filled into the `{{HORIZON_HOST}}` and `{{S3_REGION}}` placeholders:
1. `sql/01_governance.sql`: partner A's role, service user and the image repository. The base lab owns the policies.
2. `sql/02_network_pool_egress.sql`: the compute pool, the network policy and the egress.
3. `sql/00_copy_images.sql`: `COPY_LAB_IMAGES` copies `partner-engine` (built by `.github/workflows/partner-engine-image.yml`) and `lab-notebook` (from [spcs-lab-engines](https://github.com/sfc-gh-boconnor/spcs-lab-engines)) from GitHub Container Registry, in a job on Snowflake's own container runtime image.
4. Partner A's token, then `sql/03_services.sql` and `sql/03b_engine_catalog.sql` (the engine).
5. `sql/06_partner_b.sql`, partner B's token, then `sql/06b_engine_partner_b.sql` and `sql/07_engine_partner_data.sql`.
6. `sql/08_partner_notebook.sql`: copies `notebooks/` into the `LAB_CONTENT` stage and starts the partner's JupyterLab (Python and R kernels). Its address goes into `SETUP_CONFIG` as `PARTNER_NOTEBOOK_URL`, and the Lab Companion's Playground links to it.
7. `sql/09_partner_services.sql`: `PARTNER_SERVICES('STATUS' | 'RESUME' | 'SUSPEND', 'ALL' | 'PARTNER_ENGINE' | 'PARTNER_NOTEBOOK')`, the second argument starting or stopping one service, which the Lab Companion's **Facilitator > Admin > Compute** uses to show both services and start or suspend them. The engine also suspends after an idle hour and wakes on its next call; JupyterLab can't auto-suspend (Snowflake doesn't allow it with a public endpoint), so `SLEEP_LAB` suspends it after each session and `WAKE_LAB` starts both before the next.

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

## The partner catalogue returns 403 (account network policy)

Symptom: the Lab Companion's partner catalogue shows an HTTP error, and `CALL` on `PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG_AS('a', 'tables', NULL)` returns `403 Incoming request with IP/Token <ip> is not allowed to access Snowflake`.

Cause: the engine's token request (`/polaris/api/catalog/v1/oauth/tokens`) is checked against the account-level network policy. The user-level policy `PARTNER_SVC_POLICY` (partner pool only) is not applied to that request. If the account has an account-level policy that doesn't list the engine's address, the request is refused. Accounts without an account-level policy aren't affected.

Check:
1. `SHOW PARAMETERS LIKE 'NETWORK_POLICY' IN ACCOUNT;` If it returns a policy, continue. If it's empty, this isn't the cause.
2. Run the catalogue call above and note the `<ip>` in the 403 message.
3. `SELECT value:"ipv4_prefix"::VARCHAR AS range FROM TABLE(FLATTEN(INPUT => PARSE_JSON(SYSTEM$GET_SNOWFLAKE_EGRESS_IP_RANGES())));` The `<ip>` should fall inside one of these ranges. Those are the account's Snowflake egress ranges.

Fix (account-wide: any traffic from the range can reach the account, so confirm this with the account owner first):

```sql
USE ROLE ACCOUNTADMIN;
CREATE NETWORK RULE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_SF_EGRESS_INGRESS
  TYPE = IPV4 MODE = INGRESS
  VALUE_LIST = ('<range from step 3>');
ALTER NETWORK POLICY <account policy name>
  ADD ALLOWED_NETWORK_RULE_LIST = ('PHARMA_HOL.SHARE_APPS.PARTNER_SF_EGRESS_INGRESS');
```

Then run the catalogue call again and expect `"status": 200` with namespaces.

Notes:
- Use the range from step 3, not a range copied from another account. Egress ranges are per account and expire (the `expires` column). Re-check after the expiry date.
- A compute pool rule (`TYPE = COMPUTE_POOL`, `PARTNER_POOL_INGRESS`) added to the account policy did not unblock the catalogue on DEMO810 (tested 2026-12-03). Use the IP range.
- Why this is needed: the engine and JupyterLab talk to each other over Snowflake's internal service DNS (`*.svc.spcs.internal`), which the account network policy doesn't check. The blocked call is the engine's token request to the account's public host (`/polaris/api/catalog/v1/oauth/tokens`), which leaves SPCS and reaches Snowflake as inbound traffic. That's the only call the policy checks, so the rule has to allow the address that call arrives from.
- The range can't be narrowed to one address: on DEMO810 the blocked source moved across `153.45.59.128`–`153.45.59.172` between calls. The compute pool rule (`PARTNER_POOL_INGRESS`) didn't unblock the request (tested 2026-12-03). An OAuth security integration whose own network policy allowed the range didn't unblock it either (tested 2026-12-03; the test objects were removed).
- Test account: DEMO810. The `153.45.59.0/24` rule was added to `ACCOUNT_VPN_POLICY_SE` for a test and then removed (2026-12-03), because it widens an account-wide VPN policy. Add it only with the account owner's agreement, and remove it after the demo.

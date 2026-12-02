---
name: pharma-lab-build
description: "Build the pharma lab and its business-area apps in a Snowflake account from this repo: the research data sharing lab, the clinical trials app (CLINICAL_CRM) and the product costing app (PHARMA_COSTING), each on the same synthetic company. Use for: install the lab, build the clinical trials app, build the product costing app, set up a hackathon account, rebuild an app, check what is installed. Triggers: build the lab, install the apps, pharma-lab-build, product costing app, clinical trials app, hackathon setup, what packs are installed."
---

# Pharma lab: build

One skill for everything this repo builds. Every part runs on the one synthetic company in `data/master/` (`docs/SYNTHETIC_DATA.md`), so NOVA-202 in research sharing is NOVA-202 in the clinical trials app, and NVX-202 is what the costing app costs.

| Pack | Business area | Builds | Source | Time |
|---|---|---|---|---|
| Research data sharing (the lab) | Research and development | `PHARMA_HOL`, the Lab Companion, modules, the executive demo | `setup/`, `core/`, `vignettes/` | about 25 minutes |
| Clinical trials app | Clinical operations | `CLINICAL_CRM`, `CLINICAL_TRIAL_DATA`, the app `CLINICAL_CRM.APPS.CLINICAL_CRM` | `apps/clinical-trials/` | about 20 minutes |
| Product costing app | Manufacturing and finance | `PHARMA_COSTING`, dbt marts, the app `PRODUCT_COSTING` | `apps/product-costing/` | about 15 minutes |

Each app also builds on its own (a hackathon account doesn't need the lab). The home page lists packs from `PHARMA_HOL.LAB.PACK_STATUS` (`setup/18_packs.sql`).

## Rules
- Run from the repo root. Use `snow sql -c <connection>`; never open a Python connection yourself (the hook blocks it). Running the app's own scripts (`setup.py`) is fine.
- Never paste a password or token into the chat.
- Stop at every **Stop** until the user answers.

## 1. Account

1. Ask which account, exactly as `hol-one-account` step 1 (never pick a default). If they have no connection, follow that skill's new-connection steps.
2. `snow connection test -c <connection>`: show account, user and role. The role must be **ACCOUNTADMIN**. **Stop:** confirm this is the account to change.
3. Check AI works: `snow sql -c <c> -q "SELECT AI_COMPLETE('claude-sonnet-4-5', 'Reply with the word ready')"`. If it fails on a trial, the user adds a card (**Admin > Billing**); stop.

## 2. What to build

Ask with `ask_user_question` (multiSelect, header "Build"): **Research data sharing lab**, **Clinical trials app**, **Product costing app**. Default: all three. Then tell the user what each creates (table above), that it uses warehouse credits, and the times. **Stop** until they approve.

Check the tools: `snow --version` (3.28 or later), `node --version` (22 or later), `uv --version` (clinical app only).

## 3. Check the data

The data is committed; don't regenerate it unless the user asks. Prove it's the standard data:
```bash
~/data_sources/venv/bin/python setup/tools/build_pharma_master.py validate
~/data_sources/venv/bin/python setup/tools/build_product_costing.py validate    # costing
~/data_sources/venv/bin/python setup/tools/build_clinical_crm.py validate       # clinical
```
Each must end `ALL CHECKS PASSED`. Without that venv, `python3 -m pip install pandas numpy faker xgboost` into any venv. To change data, use the `pharma-synthetic-data` skill first.

## 4. Research data sharing lab

Follow `hol-one-account` from its step 2 (it runs `bash setup/provision_account.sh <c> --wait-all`). It loads the master data (`setup/01a_master_data.sql`) and creates `LAB.PACKS`.

## 5. Product costing app

Run each and check it before the next (count errors with `grep -c 'Error ─'`; any error: show it and stop):
```bash
snow sql -c <c> -f apps/product-costing/sql/01_setup.sql
snow sql -c <c> -f apps/product-costing/sql/09_raw_sap.sql
snow sql -c <c> -f apps/product-costing/sql/11_energy_market.sql
snow sql -c <c> -q "CREATE STAGE IF NOT EXISTS PHARMA_COSTING.SAP_BDC.SEED_FILES"
snow sql -c <c> -q "PUT file://$PWD/data/product_costing/*.csv.gz @PHARMA_COSTING.SAP_BDC.SEED_FILES AUTO_COMPRESS=FALSE OVERWRITE=TRUE"
snow sql -c <c> -f apps/product-costing/sql/02_load_data.sql        # COSTING_HEADER 2850, COST_COMPONENT_SPLIT 20850
snow sql -c <c> -f apps/product-costing/sql/03_analytics.sql
snow sql -c <c> -f apps/product-costing/sql/04_scenarios.sql
snow sql -c <c> -f apps/product-costing/sql/05_profitability.sql
snow sql -c <c> -f apps/product-costing/sql/06_ml_insights.sql      # trains the forecast: a few minutes
snow sql -c <c> -f apps/product-costing/sql/07_semantic_view.sql
```
Then the dbt marts the app reads:
```bash
snow dbt deploy apc --source apps/product-costing/dbt/apc --database PHARMA_COSTING --schema DBT_ANALYTICS -c <c>
snow dbt execute -c <c> --database PHARMA_COSTING --schema DBT_ANALYTICS apc build
```
On an account where the app was built before, add `--full-refresh` to the build (see the app's `AGENT.md`, Gotchas).

**Stop** before deploying (it creates an App Runtime app from `app-ui/app.yml`; no Docker):
```bash
cd apps/product-costing/app-ui && snow app deploy -c <c>
```
Record the URL it prints: `snow sql -c <c> -q "MERGE INTO PHARMA_HOL.LAB.SETUP_CONFIG t USING (SELECT 'COSTING_APP_URL' K, '<url>' V) s ON t.KEY = s.K WHEN MATCHED THEN UPDATE SET VALUE = s.V WHEN NOT MATCHED THEN INSERT (KEY, VALUE) VALUES (s.K, s.V)"` (skip if the lab isn't installed).

## 6. Clinical trials app

1. Ask for the **presenter email**: a verified email of a user in this account. The app sends real emails there when an action is approved. **Stop** for the answer.
2. Build both databases, the AI objects and the models, then run its baseline checks:
   ```bash
   cd apps/clinical-trials/backend/python && uv sync && uv run python ../setup/setup.py --connection <c> --presenter-email <email>
   ```
   It stops at the first error and prints it. It ends with `90_checks.sql`: every row must be PASS. Re-run one step with `--only <step>`; continue with `--from <step>`.
3. **Stop** before deploying:
   ```bash
   cd apps/clinical-trials && snow app deploy --connection <c>
   ```
4. Smoke-test the deployed app (needs a PAT in the connection): `SMOKE_CONNECTION=<c> node apps/clinical-trials/server/smoke.mjs <url> --quick`. Optionally warm Clara's starter answers: `node apps/clinical-trials/server/warm.mjs <url>`.
5. Record `CLINICAL_APP_URL` in `SETUP_CONFIG` as in step 5.

## 7. Attendee access and report

If the lab is installed, let attendees read the apps' data (FIN1, CLN1): `snow sql -c <c> -f setup/18b_pack_access.sql`. Then show `SELECT PACK_ID, INSTALLED, APP_URL FROM PHARMA_HOL.LAB.PACK_STATUS ORDER BY SORT_ORDER`.

Report: what was built, each app's URL, the checks' results, and anything skipped.

## Known issues (from the first install, 2 Dec 2026)
- **"It fails when I open the app"** with the service RUNNING and clean logs: the user's role has no USAGE on the service. `SHOW GRANTS ON SERVICE` doesn't work for app services, so grant with `GRANT USAGE ON APPLICATION SERVICE <db>.<schema>.<name> TO ROLE <role>` (setup/18b does this for HOL_PARTICIPANT and HOL_ADMIN).
- **No Docker anywhere.** Both apps use App Runtime `app.yml` version 2 (`snow app deploy` uploads source; Snowflake builds and runs it). A `snowflake.yml` with `build_compute_pool`/`service_compute_pool` fails with "COMPUTE_POOL 'SYSTEM_COMPUTE_POOL_CPU' cannot be specified".
- **A build failure** prints a job id: read it with `SELECT LOG FROM TABLE(<job>!SPCS_GET_LOGS())` from a file (`snow sql -f`), because zsh expands `!` on the command line.
- **Clinical setup steps** can be rerun: `--from objects`, `--skip models` (the models are already registered). `configure` is interactive and only runs with `--only configure`.
- **The deployed smoke test** needs a programmatic access token as the connection's password; with another authenticator it stops at "no token/password".
- **Rerunning `setup.py` replaces the tables**, so run `setup/18b_pack_access.sql` again afterwards.
- **Vendoring the clinical app again** (`setup/tools/vendor_clinical_trials.py`) must keep lock files byte for byte (the name map once broke an npm integrity hash); `VERBATIM` in that script does this.

## Removing an app
Ask first; it can't be undone. Costing: `DROP DATABASE PHARMA_COSTING` (the app goes with it). Clinical: `DROP DATABASE CLINICAL_CRM`, `DROP DATABASE CLINICAL_TRIAL_DATA`, the integrations `TIP_SF_API_EAI`, `CRM_WEB_FETCH_EAI`, `CLINICAL_CRM_EMAIL` and the `CRM_*` roles. Then delete its `<PACK>_APP_URL` row in `SETUP_CONFIG`.

## Stopping points
- Which account, and confirming it (step 1).
- What to build, and approval (step 2).
- The presenter email (step 6).
- Before each app deploy.
- Any failed statement or check.
- Before removing anything.

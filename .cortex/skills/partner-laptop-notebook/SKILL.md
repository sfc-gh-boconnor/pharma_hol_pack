---
name: partner-laptop-notebook
description: "Set up and run the partner laptop notebook for the External sharing demo: a venv with PyIceberg, a short-lived partner token kept in a local file, and share-demo/external_client/partner_rest_api.ipynb, which calls the Snowflake Horizon Iceberg REST API from outside Snowflake with no Snowflake login. Use when asked to prove Horizon REST API access from a laptop, install the partner notebook, run the external client, or remove the laptop token. Triggers: partner notebook, laptop, outside Snowflake, Horizon REST API, prove the API, external client, PyIceberg."
---

# Partner laptop notebook

Proves a partner can query the Iceberg tables through **Snowflake Horizon Catalog's Iceberg REST API**
(`https://<account>.snowflakecomputing.com/polaris/api/catalog`) from their own machine, with a role-restricted token and no
Snowflake login. No Java or Spark: raw REST calls, then PyIceberg.

## Files
- `share-demo/external_client/setup.sh`: venv in `share-demo/external_client/.venv` (PyIceberg 0.9.1, pandas, requests, ipykernel) and the kernel **Partner laptop (PyIceberg)**.
- `share-demo/external_client/issue_laptop_token.sh`: issues a separate `LAPTOP_<timestamp>` PAT on the partner's service user (1 to 7 days) and writes it to `share-demo/external_client/.partner.env` (git-ignored, mode 600). The engine's own token is untouched. `--remove` takes it away early.
- `share-demo/external_client/build_notebook.py`: writes `partner_rest_api.ipynb`. Edit cells there, not in the notebook.

## Steps
1. **Confirm with the user before issuing a token**: it is an account change (ALTER USER ... ADD PAT as ACCOUNTADMIN), and the token lands on their machine. Ask which partner (a: `PARTNER_SVC` / `PARTNER_READER`, the default; b: `PARTNER_COLLAB_SVC` / `PARTNER_COLLAB`) and how many days (suggest 1).
2. `bash share-demo/external_client/setup.sh` (skip if `.venv` exists).
3. `bash share-demo/external_client/issue_laptop_token.sh <days> <snow connection> [a|b]`. Never print, cat or read `.partner.env`; never put the token in a cell, a command line or the chat.
4. Open the notebook with `coco share-demo/external_client/partner_rest_api.ipynb`, choose the kernel **Partner laptop (PyIceberg)** and run the cells in order.
5. After the demo, offer `bash share-demo/external_client/issue_laptop_token.sh --remove <snow connection>`.

## What each section shows
- 1: token exchange at `/v1/oauth/tokens`, scope `session:role:<role>`.
- 2 to 4: config (the prefix), namespaces, tables, loadTable with `X-Iceberg-Access-Delegation: vended-credentials` (credential values hidden).
- 3b: the catalogue: every table's description, row count and access (direct read or policies apply), then `DM`'s column descriptions through PyIceberg. Descriptions are Snowflake comments (`setup/02b_research_descriptions.sql`), sent by Horizon as the Iceberg table property `comment` and each column's `doc`.
- 5: PyIceberg reads `STUDY` and `SITE`, which have no data policies.
- 6: for `DM` (masking), `BIOSAMPLE` (consent row access) and `MH` (lab only) the catalogue vends no storage credentials and sets `scan-planning-mode: server`, so PyIceberg 0.9.1 (which reads files directly) is denied at storage.
- 7: the same tables read through server-side scan planning (`POST .../plan`, poll `GET .../plan/{id}`): Snowflake applies the policies for the role, writes the result to a temporary `IRC_SCAN_*` Iceberg table and vends credentials to read it. `DM` returns NULL birth dates for partner A; `BIOSAMPLE` returns only consented samples (1,257).
- 8: the reads in `ACCOUNT_USAGE.ACCESS_HISTORY`.

## If it fails
- **Token exchange refused (401/403) from the laptop but the engine works**: check the partner user's network policy (`PARTNER_SVC_POLICY` allows only the partner compute pool). Snowflake's docs say user-level network policies aren't supported with Horizon IRC, but if the sign-in is refused, tell the user and don't change the policy without asking.
- **Partner b sees no tables**: partner B has no table grants until the demo's Add a second partner stop grants them.
- **`No .partner.env`**: run step 3.

UK spelling in anything you add. Don't name the customer in cells or text.

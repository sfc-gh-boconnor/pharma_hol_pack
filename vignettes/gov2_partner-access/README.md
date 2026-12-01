# GOV2: Give a partner access without a Snowflake login

| | |
|---|---|
| **Persona** | Platform Engineer |
| **Time** | ~25 min |
| **Prerequisites** | P0 (partner setup), and GOV1, or press **Fast-forward** to run `gov1_deidentified.sql` |

## Business question
> I need to give a partner least-privilege access to research results, without a Snowflake seat and without exposing individual participants.

## What you'll build
- `PHARMA_HOL.GOVERNANCE.PARTNER_AE_SUMMARY`: adverse events by study, arm and severity, with small groups held back so no individual can be picked out.

## Steps
### Check the de-identified subject table is ready
Where: the **CoCo** tab, in a **New session**
1. Paste the prompt below.
2. If it reports that the table is missing, press **Fast-forward** on this page, wait for the ticks, then run the prompt again.
```prompt
Count the rows in PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED and list its column names. Do not ask source-selection questions.
```
Expect: 600 rows and five columns: USUBJID, STUDY_ID, ARM, SEX, AGE_BAND.

### Show the endpoints a partner connects to
Where: the **CoCo** tab, same session
A partner needs one address, one warehouse name and one credential. Nothing else.
```prompt
Work out the Horizon Iceberg REST catalogue endpoint for this account: https://<hostname>/polaris/api/catalog, where <hostname> is the account's public Snowflake hostname in lower case with underscores replaced by hyphens. List the namespaces and Iceberg tables that PHARMA_HOL exposes through it, including dynamic Iceberg tables, and say why a plain view does not appear. Explain in three bullets how a partner authenticates: the service user, its read-only role and a programmatic access token that expires and is exchanged for a short-lived access token. Do not ask source-selection questions.
```
Expect: the endpoint, the namespace `RAW_DATA` with the research tables, `GOVERNANCE` with `DM_DEIDENTIFIED`, the warehouse name `PHARMA_HOL`, and the service user with its role and token.
- **Only Iceberg tables are served:** the catalogue lists Iceberg tables, including dynamic ones, and never views. That is why GOV1 builds the de-identified subjects as a dynamic Iceberg table.

```text
catalog URL:  https://<account>.snowflakecomputing.com/polaris/api/catalog
warehouse:    PHARMA_HOL          (the database the catalogue serves)
namespaces:   RAW_DATA            (tables: DM, AE, LB, BIOSAMPLE, ...)
              GOVERNANCE          (DM_DEIDENTIFIED: dynamic Iceberg table)
auth:         PAT for PARTNER_SVC, exchanged at /v1/oauth/tokens for an access token, role PARTNER_READER
```

### Call the endpoints in the research playground
Where: the **Playground** tab in the top bar
1. Press **Call** on **1. Check the catalogue**.
2. Press **Call** on **2. List namespaces**, then on **3. List tables in RAW_DATA**.
3. Press **Call** on **4. Read DM metadata**, and find the masking policy.
**Tip:** the token is never shown. You see the request with the token as dots, and the catalogue's response.
Expect: the research tables listed under `RAW_DATA`, and a token that is valid until a set date.

### Change who sees what by changing the role
Where: the **Executive demo** tab in the top bar, stop **How access works**
Every token carries one role, fixed when it is issued. Grants to that role choose the tables, and the policies on the tables check the role.
1. Open **Executive demo** and go to the **How access works** stop.
2. Compare partner A and partner B: the same tables and the same policies, but different roles.
**Tip:** to change what a partner sees, change its role's grants or the policy, not the token. Leave **Grant partner B access** to your facilitator: it changes the shared account.
Expect: partner A's birth date is hidden, and partner B sees the birth year only once it has been granted.

### Write the onboarding for a new partner
Where: the **CoCo** tab, same session
Onboarding a partner is four decisions: which tables, which role, which user, and how long the token lasts. Write them down as SQL before anyone runs them.
```prompt
Write, but do not run, the Snowflake SQL to onboard a new research partner called CRO_NOVA101 for 30 days. It must: create the role PARTNER_CRO_NOVA101; grant it USAGE on database PHARMA_HOL and schema PHARMA_HOL.RAW_DATA; grant SELECT on the Iceberg tables PHARMA_HOL.RAW_DATA.STUDY, SITE and AE only; create the service user PARTNER_CRO_NOVA101_SVC with TYPE = SERVICE and that default role; set its network policy to PARTNER_SVC_POLICY; and issue a programmatic access token with ROLE_RESTRICTION = 'PARTNER_CRO_NOVA101' and DAYS_TO_EXPIRY = 30. Then list what the partner must receive to connect, and say how the token is revoked early. Do not ask source-selection questions.
```
Expect: the statements in that order, a list of the catalogue address, warehouse, namespace, role scope, tables and token expiry, and `ALTER USER ... REMOVE PROGRAMMATIC ACCESS TOKEN` for early revocation.
**Important:** don't run it. Creating users and tokens needs an administrator; your facilitator runs `share-demo/onboard_partner.sh`, which does the same and writes the access pack.

### Build a summary a partner can safely receive
Where: the **CoCo** tab, same session
A partner usually needs counts, not rows about named people. Holding back small groups stops a count of one or two from pointing at an individual.
```prompt
Create the dynamic Iceberg table PHARMA_HOL.GOVERNANCE.PARTNER_AE_SUMMARY with TARGET_LAG = '1 hour', WAREHOUSE = PHARMA_WH and CATALOG = 'SNOWFLAKE', from PHARMA_HOL.RAW_DATA.AE joined to PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED on USUBJID. Return STUDY_ID, ARM, AESEV, COUNT(*) AS EVENTS and COUNT(DISTINCT USUBJID) AS SUBJECTS_AFFECTED, grouped by STUDY_ID, ARM and AESEV. Keep only groups with at least 5 distinct subjects. Do not return USUBJID. Do not ask source-selection questions.
```
Expect: a dynamic table with five columns and no subject identifier.
- **Why a dynamic Iceberg table:** a view would be invisible to the partner's engine. As a dynamic Iceberg table it appears in the catalogue and refreshes when new adverse events arrive.
Check: gov2_partner_summary

### Read the de-identified tables as the partner
Where: the partner console, opened from the **Playground** tab
The partner reads both tables you built, with nothing to export or send.
1. On the **Query** tab, choose **Spark SQL**.
2. Run `SHOW TABLES IN GOVERNANCE`.
3. Run `SELECT AGE_BAND, COUNT(*) AS SUBJECTS FROM GOVERNANCE.DM_DEIDENTIFIED GROUP BY AGE_BAND ORDER BY AGE_BAND`.
4. Run `SELECT * FROM GOVERNANCE.PARTNER_AE_SUMMARY ORDER BY STUDY_ID, ARM, AESEV`.
**Tip:** a new dynamic table can take a minute to appear for the partner. If it isn't listed, wait and run `SHOW TABLES IN GOVERNANCE` again.
Expect: both tables listed, five age bands that add up to 600 subjects, and the summary with no subject IDs.

## Check your work
You have a partner-ready summary that exposes no participant identifiers, and you've read it as the partner. Both de-identified tables are dynamic Iceberg tables, so the partner always reads current data. The raw tables stay protected for partners too: the birth date is masked and only externally consented biosamples are visible.

## In your organisation
This is the boundary between a governed research estate and a partner's own engine. In production, the platform security team owns who gets a role, how long a token lasts and which tables are in scope.

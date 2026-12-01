# DE1: Prepare the shared tables for Spark

| | |
|---|---|
| **Persona** | Partner Data Scientist |
| **Time** | ~25 min |
| **Prerequisites** | P0 (partner setup), and GOV1, or press **Fast-forward** to run `gov1_deidentified.sql` |

## Business question
> Before a partner's Spark job reads our tables, I need to know exactly what it will see and the answer it should get.

## What you'll build
- `PHARMA_HOL.ANALYTICS.ARM_COUNTS`: subjects per study and treatment arm, the baseline a partner's Spark query must match.

## Steps
### Check the de-identified subject table is ready
Where: the **CoCo** tab, in a **New session**
1. Paste the prompt below.
2. If it reports that the table is missing, press **Fast-forward** on this page, wait for the ticks, then run the prompt again.
```prompt
Count the rows in PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED. Do not ask source-selection questions.
```
Expect: 600 rows.

### See what an external engine will read
Where: the **CoCo** tab, same session
Media: de1_partner_flow.html | How a partner reaches the shared Iceberg tables
Snowflake-managed Iceberg tables keep their data and metadata in open formats, so a Spark job can read them through the Iceberg REST catalogue.
```prompt
For PHARMA_HOL.RAW_DATA.DM and PHARMA_HOL.RAW_DATA.BIOSAMPLE, show the Iceberg table metadata location and list every masking or row access policy attached to each. Explain in two sentences what an external engine reading these tables would see. Do not ask source-selection questions.
```
Expect: two metadata locations, a masking policy on `DM.BIRTH_DATE` and a row access policy on `BIOSAMPLE`.

The partner's Python or Spark job reaches the same tables through the endpoint from GOV2. The facilitator runs the partner's side from a laptop:
```python
from pyiceberg.catalog.rest import RestCatalog

catalog = RestCatalog(
    "horizon",
    uri="https://<account>.snowflakecomputing.com/polaris/api/catalog",
    warehouse="PHARMA_HOL",
    credential=PARTNER_PAT,  # PARTNER_SVC's programmatic access token
)
print(catalog.load_table("RAW_DATA.DM").scan().to_arrow().num_rows)
```
Expect: 600, with the birth date masked for the partner's role.
**Tip:** the **Playground** tab in the top bar makes these same REST calls, with the token hidden.

### Open the partner console and query as the partner
Where: the **Playground** tab in the top bar
The partner console is the partner's own workbench. It reads the same tables as the partner's role, not as you.
1. Press **Open the partner console**. It opens in a new tab.
2. Sign in with your lab login if asked.
3. In **Query the shared Iceberg tables**, set **Engine** to **Spark SQL**.
4. Pick the example **Birth date is masked for partners**, then press **Run**.
5. Pick **Biosamples: only externally consented rows**, then press **Run**.
6. Set **Engine** to **PyIceberg**, pick **The subject table (masked birth date)** and press **Run**. It is refused.
7. Pick **Read the studies** and press **Run**. It works, because that table has no policy.
8. Open the **Spark admin** tab at the top to see the Spark session that ran your queries.
9. Open the **Architecture** tab to see a diagram of what the console just did.
**Important:** the console is a separate service with its own sign-in. If **Open the partner console** says the console isn't running, ask your facilitator.
Expect: `BIRTH_DATE` is empty and only consented biosamples are counted. PyIceberg reads the studies but is refused on tables that carry policies, so Spark is the engine that enforces them.

### Record the answer the partner's Spark job must match
Where: the **CoCo** tab, same session
Agreeing the expected answer first turns a vague "it works" into a test you can run.
```prompt
Create the table PHARMA_HOL.ANALYTICS.ARM_COUNTS from PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED with STUDY_ID, ARM and COUNT(*) AS SUBJECTS, one row per study and arm, ordered by STUDY_ID and ARM. Do not ask source-selection questions.
```
Expect: a table with nine rows, three studies by three arms.
**Tip:** this is a plain table on purpose: a fixed baseline the partner's answer must match. For data that should stay current, such as GOV1's de-identified subjects, a dynamic Iceberg table refreshes itself and partners can read it through the catalogue.
Check: de1_arm_counts

## Check your work
You know what an external engine can read, and you hold the baseline answer. Your facilitator can then run the same query from the Spark partner engine and compare it with `ARM_COUNTS`.

## In your organisation
Writing the expected result down first gives a data steward and a partner's data scientist the same test, whichever engine the partner uses.

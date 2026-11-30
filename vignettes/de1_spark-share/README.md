# DE1: Read the shared tables from Spark

| | |
|---|---|
| **Persona** | Partner Data Scientist |
| **Time** | ~25 min |
| **Prerequisites** | GOV2 |

## Business question
> I need to query the same research data from Spark that a partner would use outside Snowflake.

## What you'll build
- `PHARMA_HOL.RAW_DATA.DM`: Iceberg subject data queried through Horizon IRC.
- `PHARMA_HOL.RAW_DATA.LB`: Iceberg laboratory results.
- `PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE`: Spark-compatible partner engine.

## Steps
### Query the partner engine
Where: the Cortex Code sidebar
The partner uses an open engine and an Iceberg REST catalog, not a Snowflake worksheet.
```prompt
Use the PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE query service to run Spark SQL: SELECT STUDY_ID, ARM, COUNT(*) AS SUBJECTS FROM RAW_DATA.DM GROUP BY STUDY_ID, ARM ORDER BY STUDY_ID, ARM. Return the result columns and row grain. Do not ask source-selection questions.
```
Expect: a grouped result from the Spark path with one row per study and treatment arm.
Check: de1_spark_query

## Check your work
The partner engine can browse the Iceberg catalogue and return a deterministic grouped research result.

## In your organisation
The same Iceberg table can serve a Spark-based partner workflow, subject to the engine's support for Horizon policy enforcement and the account's network controls.

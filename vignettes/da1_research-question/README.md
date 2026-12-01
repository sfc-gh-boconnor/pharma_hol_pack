# DA1: Answer the partner's research question

| | |
|---|---|
| **Persona** | Partner Data Scientist |
| **Time** | ~25 min |
| **Prerequisites** | GOV1, or press **Fast-forward** to run `gov1_deidentified.sql` |

## Business question
> I need a research answer a partner can reproduce outside Snowflake: is there a liver signal, and what safety events go with it?

## What you'll build
- `PHARMA_HOL.ANALYTICS.ALT_BY_ARM_VISIT`: mean alanine aminotransferase (ALT) by treatment arm and visit.
- `PHARMA_HOL.ANALYTICS.AE_BY_SEVERITY`: adverse events by severity.

## Steps
### Check the de-identified subject table is ready
Where: the **CoCo** tab, in a **New session**
1. Paste the prompt below.
2. If it reports that the table is missing, press **Fast-forward** on this page, wait for the ticks, then run the prompt again.
```prompt
Count the rows in PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED. Do not ask source-selection questions.
```
Expect: 600 rows.

### Compare the liver signal across treatment arms
Where: the **CoCo** tab, same session
Raised ALT in the higher-dose arm is a classic early liver signal, so it is the first thing a safety reviewer looks for.
Media: da1_lineage.html | Where each result comes from: shared tables, the de-identified subjects, then your results
```prompt
Create the table PHARMA_HOL.ANALYTICS.ALT_BY_ARM_VISIT from PHARMA_HOL.RAW_DATA.LB joined to PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED on USUBJID. For LBTESTCD = 'ALT', return ARM, VISIT, VISITNUM and ROUND(AVG(LBSTRESN), 1) AS MEAN_ALT, one row per arm and visit, ordered by ARM and VISITNUM. Do not ask source-selection questions.
```
Expect: a table with 12 rows, three arms by four visits.
Check: da1_alt_signal

### Set the safety events beside it
Where: the **CoCo** tab, same session
A signal means more alongside what patients actually experienced.
```prompt
Create the table PHARMA_HOL.ANALYTICS.AE_BY_SEVERITY from PHARMA_HOL.RAW_DATA.AE with AESEV and COUNT(*) AS EVENTS, one row per severity. Do not ask source-selection questions.
```
Expect: a table with three rows: MILD, MODERATE and SEVERE.
Check: da1_ae_severity

## Check your work
You have reproducible results a partner can recompute from the shared tables. The high-dose arm's mean ALT should rise across visits.

## In your organisation
This is the workflow a research organisation can show study teams and partners: share a governed data product, then let each consumer answer their own questions with the tools they already use.

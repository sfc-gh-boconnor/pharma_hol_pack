# DA1: Answer the partner's research question

| | |
|---|---|
| **Persona** | Partner Data Scientist |
| **Time** | ~25 min |
| **Prerequisites** | DE1 |

## Business question
> I need a research answer that a partner can reproduce outside Snowflake: where is the liver signal, and what safety events accompany it?

## What you'll build
- ALT results from `PHARMA_HOL.RAW_DATA.LB` by treatment arm and visit.
- Adverse events from `PHARMA_HOL.RAW_DATA.AE` by severity.
- A reproducible research question answered through the shared Iceberg surface.

## Steps
### Compare the treatment signal
Where: the Cortex Code sidebar
A partner needs an answer at the clinical question's grain, not a file dump.
```prompt
Query PHARMA_HOL.RAW_DATA.LB joined to PHARMA_HOL.RAW_DATA.DM on USUBJID. For LBTESTCD = 'ALT', calculate ROUND(AVG(LBSTRESN), 1) by ARM and VISIT, ordered by ARM and VISITNUM. Then query PHARMA_HOL.RAW_DATA.AE for COUNT(*) by AESEV. State the row grain and the two result sets. Do not ask source-selection questions.
```
Expect: ALT means by treatment arm and visit, followed by adverse-event counts by severity.
Check: da1_research_answer

## Check your work
The partner can reproduce a clinically meaningful answer from shared research tables without receiving raw participant identifiers.

## In your organisation
This is the research workflow Novara can demonstrate to study teams and partners: share a governed data product, then let consumers answer their own domain questions with the tools they already use.

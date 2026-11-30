# GOV1: Protect participant data before sharing

| | |
|---|---|
| **Persona** | Research Data Steward |
| **Time** | ~25 min |
| **Prerequisites** | C0 |

## Business question
> I need to prove that participant privacy controls still apply when research data is shared with an external partner.

## What you'll build
- `PHARMA_HOL.RAW_DATA.DM`: synthetic subject demographics with a masked birth date.
- `PHARMA_HOL.RAW_DATA.BIOSAMPLE`: synthetic sample metadata filtered by external-sharing consent.
- `PHARMA_HOL.POLICIES.MASK_BIRTH_DATE`: column policy for participant birth dates.

## Steps
### Confirm the governed research surface
Where: the Cortex Code sidebar
The partner needs a stable Iceberg surface, not a copy of every source system.
```prompt
Use PHARMA_HOL.RAW_DATA.DM and PHARMA_HOL.RAW_DATA.BIOSAMPLE. Confirm that DM has 600 synthetic subject rows and BIOSAMPLE has 1,800 synthetic sample rows. Report the row grain and the join key USUBJID. Do not ask source-selection questions.
```
Expect: the two Iceberg tables and their grains are identified.
Check: gov1_sources

## Check your work
The research tables are published as Iceberg and the protection policies are attached to the sensitive columns and consent-controlled rows.

## In your organisation
A research data steward can publish one governed data product for clinical operations, safety and biosamples while keeping privacy controls close to the data.

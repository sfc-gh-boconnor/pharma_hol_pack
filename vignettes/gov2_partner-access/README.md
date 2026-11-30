# GOV2: Give a partner access without a Snowflake login

| | |
|---|---|
| **Persona** | Platform Engineer |
| **Time** | ~25 min |
| **Prerequisites** | GOV1 |

## Business question
> I need a partner identity with least-privilege access to research Iceberg tables, without giving the partner a Snowflake UI seat.

## What you'll build
- `PARTNER_READER`: read-only role for the shared Iceberg surface.
- `PHARMA_HOL.SHARE_APPS.PARTNER_PAT`: partner credential stored as a Snowflake secret.
- `PHARMA_HOL.RAW_DATA.PARTNER_STUDY`: curated table surface for engines without policy scan-plan support.

## Steps
### Inspect the partner boundary
Where: the Cortex Code sidebar
A partner should receive only the objects and credential path required for the research question.
```prompt
Inspect PHARMA_HOL.RAW_DATA.PARTNER_STUDY and PHARMA_HOL.RAW_DATA.STUDY. Confirm that PARTNER_STUDY exposes only STUDY_ID, STUDY_TITLE, THERAPEUTIC_AREA, INVESTIGATIONAL_PRODUCT, PHASE and STATUS. Do not reveal or request any PAT value.
```
Expect: the curated partner surface has six columns and no participant-level identifiers.
Check: gov2_partner_surface

## Check your work
The partner surface is curated and the partner role is read-only. The PAT itself is never pasted into the lab prompt or committed to the repository.

## In your organisation
This is the boundary between Novara's governed research estate and a partner's external engine. In production, identity issuance and expiry would be owned by the platform security team.

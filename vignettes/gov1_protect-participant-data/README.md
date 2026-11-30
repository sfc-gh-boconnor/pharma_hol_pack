# GOV1: Protect participant data before sharing

| | |
|---|---|
| **Persona** | Research Data Steward |
| **Time** | ~25 min |
| **Prerequisites** | C0 |

## Business question
> I need to prove that participant privacy controls still apply when research data is shared with an external partner.

## What you'll build
- `PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED`: one row per subject, with an age band instead of a birth date, safe to hand to a partner.

## Steps
### Confirm the governed research tables
Where: the **CoCo** tab, in a **New session**
You can only protect what you have identified, so start with the two tables that hold participant-level data.
```prompt
Use PHARMA_HOL.RAW_DATA.DM and PHARMA_HOL.RAW_DATA.BIOSAMPLE. Confirm that DM has 600 synthetic subject rows and BIOSAMPLE has 1,800 synthetic sample rows. Report the row grain of each and the join key USUBJID. Do not ask source-selection questions.
```
Expect: DM is one row per pseudonymised subject, BIOSAMPLE is one row per collected sample, and both join on USUBJID.
Check: gov1_sources

### Hand the partner an age band, not a birth date
Where: the **CoCo** tab, same session
A partner rarely needs an exact birth date. An age band answers the research question and keeps the person harder to identify.
```prompt
Create the view PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED from PHARMA_HOL.RAW_DATA.DM with exactly these columns: USUBJID, STUDY_ID, SITE_ID, ARM, SEX and AGE_BAND. AGE_BAND is the subject's age in whole years at RFSTDTC, rounded down to the decade and written like '40s'. Do not include BIRTH_DATE or RFSTDTC. One row per subject. Do not ask source-selection questions.
```
Expect: a view with 600 rows and six columns, and no birth date.
Check: gov1_deidentified_view

## Check your work
The research tables are identified and you have built a de-identified subject view. The platform has already attached a masking policy to `DM.BIRTH_DATE` and a consent filter to `BIOSAMPLE`; later modules show them working for a partner.

## In your organisation
A research data steward can publish one governed data product for clinical operations, safety and biosamples, keeping de-identification and consent controls next to the data rather than in each partner extract.

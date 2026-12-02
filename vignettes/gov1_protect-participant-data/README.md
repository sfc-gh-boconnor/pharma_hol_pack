# GOV1: Protect participant data before sharing

| | |
|---|---|
| **Persona** | Research Data Steward |
| **Time** | ~30 min |
| **Prerequisites** | C0 |

## Business question
> I need to prove that participant privacy controls still apply when research data is shared with an external partner.

## What you'll build
- `PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED`: a dynamic Iceberg table with one row per subject, an age band instead of a birth date, and no group small enough to point at one person.

## Steps
### See what you'll build and check
Where: here in the Lab Companion
Removing the birth date isn't enough on its own. A partner can still pick someone out if a group of people is very small, so you check that too.
Media: gov1_deid_flow.html | From raw subjects to a de-identified table a partner can read
- **De-identify:** replace the birth date with an age band, and drop the dates that help identify someone.
- **Small numbers:** every combination a partner can filter on must hold at least 5 people. Smaller groups are merged.
- **Pseudonymised:** no direct identifiers remain, and the subject ID is a study code that only the sponsor can link back.
- **Shared as Iceberg:** a dynamic Iceberg table stays fresh as the raw data changes, and partners read it through the same catalogue.
Expect: you know the four checks the table must pass before a partner sees it.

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
Drop the view PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED if it exists. Then create the dynamic Iceberg table PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED with TARGET_LAG = '1 hour', WAREHOUSE = PHARMA_WH and CATALOG = 'SNOWFLAKE', from PHARMA_HOL.RAW_DATA.DM, with exactly these columns: USUBJID, STUDY_ID, SITE_ID, ARM, SEX and AGE_BAND. AGE_BAND is the subject's age in whole years at RFSTDTC, rounded down to the decade and written like '40s'. Do not include BIRTH_DATE or RFSTDTC. One row per subject. Do not ask source-selection questions.
```
Expect: a dynamic table with 600 rows and six columns, and no birth date.
- **Why a dynamic Iceberg table, not a view:** partners' engines only see Iceberg tables in the catalogue. A view is invisible to them, while a dynamic Iceberg table refreshes itself from the raw data.
Check: gov1_deidentified_view

### Check no group is small enough to identify someone
Where: the **CoCo** tab, same session
If only one 70-year-old woman joined at one site, an age band and a site still identify her. The usual rule is that every group a partner can see holds at least 5 people.
```prompt
In PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED, count subjects in every combination of STUDY_ID, SITE_ID, AGE_BAND and SEX, and report the smallest group and how many groups have fewer than 5 subjects. Then recreate the dynamic Iceberg table with the same settings but without SITE_ID, and with AGE_BAND as 'under 40', '40 to 59', '60 to 69' and '70 and over' from the age at the first dose (DATEDIFF in years from BIRTH_DATE to RFSTDTC). Count again by STUDY_ID, AGE_BAND and SEX and report the smallest group. Do not ask source-selection questions.
```
Expect: before, the smallest group is 1 person and hundreds of groups are under 5. After, the smallest group is 5 and none is under 5.
**Tip:** merging bands and dropping the site loses detail. That trade-off is the steward's call, and the count shows the reason for it.
Check: gov1_small_cells

### Check it is pseudonymised
Where: the **CoCo** tab, same session
Pseudonymised means nothing in the table names or points at a person directly, and the subject ID can only be linked back by the sponsor.
```prompt
List the columns of PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED and confirm none is a direct identifier: no birth date, no dates of visits or enrolment, no site, no name or initials. Then confirm every USUBJID matches the study code pattern SUBJ- followed by five digits. Do not ask source-selection questions.
```
Expect: five columns (USUBJID, STUDY_ID, ARM, SEX, AGE_BAND), and all 600 subject IDs are study codes.
Check: gov1_pseudonymised

## Check your work
You've built a de-identified subject table that passes three checks: no birth date, no group under 5 people, and no direct identifiers. It's a dynamic Iceberg table, so it stays up to date and partners can read it. The raw tables keep their masking policy on `DM.BIRTH_DATE` and their consent filter on `BIOSAMPLE`.

## In your organisation
A research data steward publishes one governed, de-identified data product and proves its safety with checks anyone can rerun, instead of reviewing each partner extract by hand. The small-numbers rule (often called k-anonymity) and the pseudonymisation check are the evidence a privacy review asks for.

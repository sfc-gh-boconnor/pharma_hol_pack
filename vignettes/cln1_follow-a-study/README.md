# CLN1: Follow a study from partner data to the sites behind it

| | |
|---|---|
| **Persona** | Clinical Operations Lead |
| **Time** | ~20 min |
| **Prerequisites** | The clinical trials app, built with the `pharma-lab-build` skill |

## Business question
> A research partner is analysing NOVA-202 from our shared data. Is the study on track at the sites we manage, and how do the shared data and our operational data line up?

## What you'll build
- A site-by-site view of NOVA-202 recruitment from the clinical trial data the app reads.
- `PHARMA_HOL.ANALYTICS.STUDY_ACROSS_THE_BUSINESS`: one row per active study, joining what partners see, what the clinical team runs and what finance costs.

## Steps
### See how NOVA-202 is recruiting
Where: the **CoCo** tab, in a **New session**
The clinical trials app keeps its trial data in `CLINICAL_TRIAL_DATA`. NOVA-202 there is the same study partners analyse in `PHARMA_HOL.RAW_DATA`.
```prompt
From CLINICAL_TRIAL_DATA.COMBINED.FCT_SITE_PERFORMANCE, show each site for STUDY_ID 'NOVA-202': SITE_ID, COUNTRY_NAME, PI_NAME, PLANNED_ENROLLMENT_TO_DATE, ACTUAL_ENROLLMENT_TOTAL, PERFORMANCE_STATUS and PROJECTED_DELAY_WEEKS, most delayed first, with a total row for planned and actual enrolment. Do not ask source-selection questions.
```
Expect: 11 sites in Spain, the Netherlands and the United States, all On Track: 1,621 enrolled against 1,650 planned to date. The most delayed is 4 weeks behind.
Check: cln1_site_performance

### Line it up with the shared data
Where: the **CoCo** tab, same session
The pharma master data (`PHARMA_HOL.MASTER`) is the one list of studies, compounds and sites every part of the business uses.
```prompt
Create the view PHARMA_HOL.ANALYTICS.STUDY_ACROSS_THE_BUSINESS with one row for each study in PHARMA_HOL.MASTER.STUDY whose STATUS is not 'Completed': STUDY_ID, STUDY_TITLE, the compound's GENERIC_NAME from PHARMA_HOL.MASTER.COMPOUND (joined on INVESTIGATIONAL_PRODUCT = COMPOUND_ID), SUBJECTS_SHARED (the count of PHARMA_HOL.RAW_DATA.DM rows for the study, 0 if none), APP_SITES (the count of PHARMA_HOL.MASTER.STUDY_SITE rows for the study with SOURCE = 'Clinical trials app'), ENROLLED (the sum of ACTUAL_ENROLLMENT_TOTAL in CLINICAL_TRIAL_DATA.COMBINED.FCT_SITE_PERFORMANCE for the study) and PRODUCTS_COSTED (the count of PHARMA_HOL.MASTER.PRODUCT rows for the compound). Then show the rows where SUBJECTS_SHARED > 0. Do not ask source-selection questions.
```
Expect: NOVA-202 and NOVA-303. NOVA-202 has 200 subjects shared, 11 app sites, 1,621 enrolled and 2 products costed. NOVA-101 is completed, so it isn't listed.
Check: cln1_study_view

### See it in the app
Where: the **clinical trials app** (its link is on the home page)
1. Open **Sites** and filter to **NOVA-202**.
2. Open a site, then **Next Best Actions**.
3. Ask Clara, the app's agent, `How is NOVA-202 recruiting, and which site needs attention first?`
Partner data sharing, the CRM and costing all describe one company, so the study id is the join.

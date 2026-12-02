# REG1: Recruit fairly from the research registry

| | |
|---|---|
| **Persona** | Clinical Operations Lead |
| **Time** | ~30 min |
| **Prerequisites** | C1 |

## Business question
> Can we find enough eligible people for each trial, and are we recruiting them fairly, or are some communities left out?

## What you'll build
- `PHARMA_HOL.GOVERNANCE.RECRUITMENT_EQUITY`: UK recruitment rate by study and deprivation, with small groups held back, so the equity gap can be shared without pointing at anyone.

## Steps
### See who is in the registry
Where: the **CoCo** tab, in a **New session**
The registry is the list of people who agreed to be contacted about research. Trial subjects are recruited from it. As an analyst you read it through a protected view: no names, contact details or exact postcodes.
```prompt
In PHARMA_HOL.REGISTRY.REGISTRY_ANALYST, count the people, then count them by COUNTRY_NAME and by SMOKING_STATUS. Show five UK rows with POSTCODE_DISTRICT, AGE_DECADE, SEX, LOCAL_AUTHORITY_NAME, IMD_DECILE and ETHNIC_GROUP. Do not ask source-selection questions.
```
Expect: 127,140 people who agreed to data sharing, 76,116 of them (60%) in the United Kingdom, about one in eight current smokers, and no name, email or full postcode anywhere.
- **Synthetic people, real places:** every row is made up, but the postcodes, deprivation, census mix and health conditions come from real UK open data, so the patterns look like a real catchment.

### Read the eligibility rules
Where: the **CoCo** tab, same session
Each study recruits people with its own condition, in an age range, without certain other conditions.
```prompt
Show every row of PHARMA_HOL.REGISTRY.STUDY_ELIGIBILITY. Then, from PHARMA_HOL.REGISTRY.RECRUITMENT_POOL, count the eligible people and the number with RECRUITED = TRUE for each STUDY_ID. Do not ask source-selection questions.
```
Expect: three studies. NOVA-101 (atopic dermatitis) has 2,739 eligible people, NOVA-202 (type 2 diabetes with kidney disease) 1,338, and NOVA-303 (lung cancer) only 253, of whom 134 were recruited.
- **One row per person and study:** someone eligible for two studies appears twice, but is only ever recruited into one.

### Check whether a rare study can recruit
Where: the **CoCo** tab, same session
Lung cancer is rare, so the trial competes for a small number of patients.
```prompt
In PHARMA_HOL.REGISTRY.RECRUITMENT_POOL for STUDY_ID = 'NOVA-303', report eligible people, recruited people and the recruitment rate as a whole percentage for each SITE_ID, ordered by SITE_ID. Say which sites have fewer than 10 eligible people. Do not ask source-selection questions.
```
Expect: about half of everyone eligible was recruited. The two UK sites (S01, S02) have 40 and 113 eligible people; most sites abroad have fewer than 15, and S03, S07, S10, S11 and S12 fewer than 10.
**Tip:** this is why the study moved subjects to the UK sites. A site can't recruit more patients than it has.

### Compare recruited with eligible
Where: the **CoCo** tab, same session
Equity means comparing who was recruited with who could have been. Compare the two common-condition studies, where recruitment is selective.
```prompt
In PHARMA_HOL.REGISTRY.RECRUITMENT_POOL, for COUNTRY = 'GB' and STUDY_ID in 'NOVA-101' and 'NOVA-202', report eligible people, the number with RECRUITED = TRUE and the recruitment rate as a percentage to one decimal place: overall, by IMD_DECILE grouped into 'deciles 1-2', 'deciles 3-4' and 'deciles 5-10', and by ETHNIC_GROUP grouped into 'White' and 'Ethnic minority groups'. Do not ask source-selection questions.
```
Expect: 111 of 2,497 recruited (4.4%) overall; 2.1% in deciles 1-2 against 5.4% in deciles 5-10, less than half; and 3.7% for ethnic minority groups against 4.6% for White people.
**Tip:** decile 1 is the most deprived tenth of areas in England or Wales.

### Build a summary you can share
Where: the **CoCo** tab, same session
To report the gap to the trial board, keep only groups large enough to protect people.
```prompt
Create the table PHARMA_HOL.GOVERNANCE.RECRUITMENT_EQUITY from PHARMA_HOL.REGISTRY.RECRUITMENT_POOL for COUNTRY = 'GB' and STUDY_ID in 'NOVA-101' and 'NOVA-202', with columns STUDY_ID, DEPRIVATION ('deciles 1-2', 'deciles 3-4', 'deciles 5-10' from IMD_DECILE), ELIGIBLE (count of people), RECRUITED (count with RECRUITED = TRUE) and RECRUITED_PCT (one decimal place). Set RECRUITED and RECRUITED_PCT to NULL wherever RECRUITED is below 10, and add a column SUPPRESSED that is TRUE for those rows. One row per study and deprivation group. Do not ask source-selection questions.
```
Expect: six rows. Three have fewer than 10 recruited, including the most deprived group in both studies, so their counts and rates are held back.
Check: reg1_equity_table
- **Holding back hides the gap:** the rows held back are the very groups the gap is about. The summary needs the totals from the step before as well, with wider groups.

### Decide what to change
Where: the **CoCo** tab, same session
```prompt
From PHARMA_HOL.GOVERNANCE.RECRUITMENT_EQUITY and the earlier results, write three short recommendations for the next recruitment wave at the UK sites, in plain English for a clinical operations lead. Cover deprivation, ethnicity and the lung cancer study's site capacity. Do not ask source-selection questions.
```
Expect: practical actions such as outreach in the most deprived areas, community partners, more lung cancer sites or oncology referrals. No figure under 10 people is quoted.

## Check your work
You have checked each study's feasibility, found that recruitment is lower in the most deprived areas, and built a shareable equity table with every small count held back.

## In your organisation
Research registries and recruitment platforms hold exactly this mix: identifiable people, consent flags, health conditions and sensitive characteristics like ethnicity. Feasibility and equity monitoring are increasingly expected by funders and regulators, such as the NIHR's INCLUDE guidance and the FDA's diversity action plans. Doing it in Snowflake means one governed copy of the registry, analysts who never see identifiers, and small-number rules applied before any result leaves the team.

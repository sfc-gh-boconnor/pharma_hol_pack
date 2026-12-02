# GOV4: Protect a research registry

| | |
|---|---|
| **Persona** | Data Protection Officer |
| **Time** | ~30 min |
| **Prerequisites** | C1 |

## Business question
> Our research registry holds names, contact details, ethnicity and health conditions. I need to prove that analysts and partners can only ever see what they should, and that new tables are protected the moment they're created.

## What you'll build
- `PHARMA_HOL.GOVERNANCE.REGISTRY_FEASIBILITY`: eligible people by site, age decade and sex, every group at least 10, with its columns classified so the registry's masking applies to it automatically.

## Steps
### Find the personal data in the registry
Where: the **CoCo** tab, in a **New session**
Every personal column in `PHARMA_HOL.REGISTRY.REGISTRY_PERSON` carries the tag `PHARMA_HOL.POLICIES.PERSONAL_DATA`, with one of three classes.
```prompt
List every column of PHARMA_HOL.REGISTRY.REGISTRY_PERSON with its PHARMA_HOL.POLICIES.PERSONAL_DATA tag value, using INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS, grouped by tag value. Explain in one line each what DIRECT_IDENTIFIER, QUASI_IDENTIFIER and SPECIAL_CATEGORY mean under UK GDPR. Do not ask source-selection questions.
```
Expect: 7 direct identifiers (PERSON_ID, names, date of birth, email, phone, address), 6 quasi-identifiers (postcode, LSOA, age, sex, deprivation decile, locality) and 2 special category columns, ETHNIC_GROUP and SMOKING_STATUS.
- **Quasi-identifiers:** none names a person alone, but a postcode, age and sex together often single one out. That's why they are generalised rather than shown or hidden outright.

### See which rules protect it
Where: the **CoCo** tab, same session
```prompt
Using INFORMATION_SCHEMA.POLICY_REFERENCES for PHARMA_HOL.REGISTRY.REGISTRY_PERSON, list each policy, its kind, the column it protects and the tag it came through. Then show the bodies of PHARMA_HOL.POLICIES.MASK_PD_STRING and PHARMA_HOL.POLICIES.RAP_REGISTRY_CONSENT with DESCRIBE, and explain in plain English what the registry steward, an analyst (HOL_PARTICIPANT) and any other role each see. Do not ask source-selection questions.
```
Expect: 15 masking references, all through the PERSONAL_DATA tag, and one row access policy on CONSENT_DATA_SHARING. The steward sees everything; an analyst sees direct identifiers as `****`, postcode cut to its district and age to its decade; any other role sees nothing.
- **Tag-based masking:** the policy is attached to the tag, not to each column, so tagging a column is all it takes to protect it.

### Prove what an analyst can see
Where: the **CoCo** tab, same session
Analysts read the registry through a secure view. Masking is a second line of defence, not the only one.
```prompt
As the current role, run three queries and report each result or error: COUNT(*) from PHARMA_HOL.REGISTRY.REGISTRY_ANALYST, COUNT(*) from PHARMA_HOL.REGISTRY.REGISTRY_PERSON, and COUNT(*) from PHARMA_HOL.REGISTRY.LINKAGE. Then list the columns of REGISTRY_ANALYST and say which personal data classes it leaves out. Do not ask source-selection questions.
```
Expect: 127,140 rows from the view (only people who agreed to data sharing), "Insufficient privileges" on the registry table, and "does not exist or not authorized" on the linkage. The view has no names, contact details, dates of birth or full postcodes.
- **Why a view as well as masking:** your role can apply tags, so in principle it could take one off. The view leaves the identifiers out and filters on consent itself, so nothing changes if a tag does.
- **The linkage:** `LINKAGE` connects trial subjects to registry people. Only the registry steward can read it, so trial data and identities never meet in an analyst's query.

### Keep health data inside the team
Where: the **CoCo** tab, same session
Health conditions are special category data. The registry's conditions stay with the steward, and the trial subjects' medical history (`RAW_DATA.MH`) is for the lab team only, even though it sits next to tables partners can read.
```prompt
For PHARMA_HOL.RAW_DATA.MH, list its column tags from INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS, its policies from INFORMATION_SCHEMA.POLICY_REFERENCES, and the roles with SELECT on it from SHOW GRANTS ON ICEBERG TABLE. Show three rows of USUBJID, MHTERM, MHCAT and MHSTDTC. Then try COUNT(*) on PHARMA_HOL.REGISTRY.REGISTRY_CONDITION and report the result. Do not ask source-selection questions.
```
Expect: MHTERM, MHDECOD and MHSTDTC tagged SPECIAL_CATEGORY, a row access policy RAP_LAB_ONLY, SELECT for HOL_PARTICIPANT only, diagnosis dates shown as January 1st of the year, and "does not exist or not authorized" on the condition table.
- **Why the row policy as well:** new Iceberg tables in `RAW_DATA` are granted to partner A automatically. Setup takes `MH` back, and the row access policy hides every row from any other role in case a grant ever returns.

### Protect a new table the moment it's created
Where: the **CoCo** tab, same session
```prompt
Create the table PHARMA_HOL.GOVERNANCE.REGISTRY_FEASIBILITY from PHARMA_HOL.REGISTRY.REGISTRY_ANALYST with NEAREST_SITE_ID, AGE_DECADE, SEX and PEOPLE (count of people), keeping only groups with at least 10 people. Then set the tag PHARMA_HOL.POLICIES.PERSONAL_DATA = 'QUASI_IDENTIFIER' on AGE_DECADE and SEX. Finally list the policies now on the table from INFORMATION_SCHEMA.POLICY_REFERENCES. Do not ask source-selection questions.
```
Expect: the table, two tagged columns, and two masking policies attached to it without any `ALTER ... SET MASKING POLICY`.
Check: gov4_feasibility_table
Check: gov4_feasibility_tagged

### Write the protection note
Where: the **CoCo** tab, same session
```prompt
Write a one-page data protection note for the research registry, for a data protection officer: what personal data it holds by class (including health conditions and smoking), the lawful basis to consider for research (UK GDPR Article 6(1)(e) or (f), and Article 9(2)(j) for ethnic group and health data), who can see what, how consent limits use, how trial subjects are linked to registry people, and what a partner can ever receive. Use only what you found in this session. Do not ask source-selection questions.
```
Expect: a short note that matches what you found, and says partners only ever receive aggregates through approved requests.

## Check your work
You can show every personal column and its class, the policies that protect it, what each role sees, and a new table that was protected the moment you tagged it.

## In your organisation
Registries, consent platforms and recruitment databases sit under UK GDPR and the common law duty of confidentiality. Classifying columns once with tags, and attaching masking to the tags, means protection follows the data into every new table and pipeline, instead of depending on someone remembering a policy for each column. Pair it with secure views and steward-only linkage tables, so no single privilege can expose identities.

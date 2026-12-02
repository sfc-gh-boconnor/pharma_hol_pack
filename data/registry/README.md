# Synthetic research registry

`registry_person.csv.gz` is a synthetic register of 200,000 people who have agreed to be contacted about research, and `registry_condition.csv.gz` lists their long-term conditions (one row per person per condition). Trial subjects are recruited from it. **No row describes a real person.** Names, dates of birth, contact details, house numbers and diagnoses are made up. Places are real, but no row is a real household.

It is built once, offline, by `setup/tools/build_research_registry.py`, and loaded at install by `setup/01b_registry_seed.sql`. Attendees never run the builder.

## Who is in it

| Share | Where | Geography and demographics |
| --- | --- | --- |
| 60% (120,000) | Within 60 km of the two UK sites (Cambridge, Manchester), England and Wales | A real residential postcode (ONS NSPL), with its LSOA, local authority, region, NHS integrated care board and deprivation decile. Age band and ethnic group drawn from the Census 2021 mix of the person's own LSOA. |
| 40% (80,000) | Populated localities within 60 km of the other ten sites | A real locality (Overture Maps divisions), sampled by population, each site with equal weight. No deprivation decile (IMD is UK-only) and no ethnic group. |

## Columns

| Column | Class | Notes |
| --- | --- | --- |
| `PERSON_ID` | Direct identifier | `REG1000000` upwards. Never shared: trial subjects link to it only through the private linkage table. |
| `FIRST_NAME`, `LAST_NAME` | Direct identifier | Faker, in the person's country locale. |
| `DATE_OF_BIRTH` | Direct identifier | As-of date (1 December 2026) minus age, minus 0 to 364 days. |
| `EMAIL`, `PHONE`, `ADDRESS_LINE_1` | Direct identifier | Faker. Emails use the reserved `example.org` domain, so none reaches a real mailbox. Street addresses are generated, not real properties. |
| `POSTCODE`, `LSOA_CODE` | Quasi-identifier | UK only. Real postcode and LSOA. |
| `SEX`, `AGE` | Quasi-identifier | 51% female. Adults 18 to 94. |
| `LOCALITY`, `REGION_NAME`, `COUNTRY`, `COUNTRY_NAME`, `NEAREST_SITE_ID` | Quasi-identifier | `LOCALITY` is the local authority in the UK and the Overture locality elsewhere. |
| `LOCAL_AUTHORITY_CODE`/`_NAME`, `ICB_CODE`/`_NAME` | Quasi-identifier | UK only. |
| `IMD_DECILE` | Quasi-identifier | UK only. 1 is the most deprived tenth of areas in that nation (English IMD 2025, Welsh WIMD). |
| `ETHNIC_GROUP` | Special category | UK only. The five Census 2021 high-level groups: ASIAN, BLACK, MIXED, WHITE, OTHER. |
| `SMOKING_STATUS` | Special category | CURRENT, EX or NEVER. Current smoking falls with age and rises with deprivation; 12.1% current overall. |
| `REGISTERED_ON` | | Up to six years before the as-of date. |
| `CONSENT_CONTACT`, `CONSENT_DATA_SHARING`, `CONSENT_SAMPLES` | Consent | About 86% agree to contact. Sharing and samples are narrower, and only given with contact. |

## Conditions (`registry_condition.csv.gz`)

Columns: `PERSON_ID, CONDITION, DIAGNOSED_YEAR`. Every column but the id is special category data (health). Diagnoses are as recorded at trial screening, so every year is 2024 or earlier.

| Condition | Rate set from | People |
| --- | --- | --- |
| Hypertension, type 2 diabetes, chronic kidney disease, asthma, COPD, coronary heart disease, atrial fibrillation, heart failure, depression | QOF 2024-25 adult prevalence for the person's sub-ICB location (England's rate outside England). Type 2 is 90% of QOF diabetes. | 1,800 to 39,000 each |
| Atopic dermatitis | 2.4% of adults, 58% women (Kleyn et al. 2023, UK CPRD) | about 4,900 |
| Lung cancer | about 0.22% of adults (Macmillan: about 120,000 people living with lung cancer in the UK, December 2025) | about 460 |

- **Who gets what:** each condition's risk combines an age profile, a male-to-female ratio, the area's Census 2021 bad-health share and smoking (COPD, lung cancer, heart disease). It's then scaled so each area matches its target rate.
- **Conditions that go together:** diabetes is more likely with hypertension, CKD with diabetes or hypertension, and heart failure with coronary heart disease.
- **Names only, no codes:** ICD-10 codes are WHO copyright and need a licence to distribute, so the data carries plain condition names.
- **Validation:** each sub-ICB's prevalence is within sampling noise of QOF, with age and deprivation gradients, CKD at four times its overall rate among people with diabetes, lung cancer under 1%, and the smoking mix.

## Method

- **Size:** 200,000 people, so that a rare study condition (lung cancer) still gives most sites enough eligible patients.
- **Determinism:** one seed (`SEED = 20261201`) drives everything, and Faker is seeded per locale. Gzip timestamps are zeroed, so the same inputs give a byte-identical file.
- **UK people:** postcodes are sampled with replacement from all live residential postcodes in the catchment, so areas with more homes get more people. Age is a census 5-year band then a uniform age within it (the 15 to 19 band counts only 18 and 19). Ethnic group is drawn from the person's own LSOA.
- **Elsewhere:** localities are sampled by population within each site's 60 km catchment. Ages are uniform 18 to 85.
- **Validation:** `validate` checks the row count, the UK share, adult ages and complete UK fields. It also checks that the sample's age and ethnic-group mix matches the catchment census mix (total variation distance under 0.03), that every deprivation decile is represented, and the condition checks above.

## Sources and attribution

- **Quality and Outcomes Framework (QOF), 2024-25** (NHS England, published 28 August 2025), raw data `QOF2425.zip`: register sizes by GP practice, aggregated to sub-ICB locations. Contains information from NHS England, licenced under the current version of the Open Government Licence.
- **Census 2021, TS037 (general health)** by LSOA, from Nomis. Office for National Statistics, Open Government Licence v3.0.
- **Atopic dermatitis prevalence:** Kleyn CE et al. Prevalence and treatment patterns of adult atopic dermatitis in the UK Clinical Practice Research Datalink. Skin Health Dis. 2023;3(4):e232. Figure cited, no data copied.
- **Lung cancer prevalence:** Macmillan Cancer Support, cancer prevalence estimates (December 2025). Figure cited, no data copied.
- **Smoking:** ONS, Adult smoking habits in the UK: 2023 (11.9% of adults). Figure cited.

The UK source downloads are in `~/data_sources/ogl` (not committed), mostly the same downloads the banking pack uses, plus `qof2425.zip`:

- **ONS National Statistics Postcode Lookup (NSPL), August 2026.** Contains OS data © Crown copyright and database right; Royal Mail data © Royal Mail copyright and database right; National Statistics data © Crown copyright and database right. Open Government Licence v3.0.
- **English Indices of Deprivation 2025 and the Welsh Index of Multiple Deprivation**, ranks via NSPL. Open Government Licence v3.0.
- **Census 2021, TS007A (age) and TS021 (ethnic group)**, by LSOA, from Nomis. Office for National Statistics, Open Government Licence v3.0.
- **Overture Maps, divisions**, through CARTO's Snowflake Marketplace listing. See `data/reference/README.md` for the licence to confirm.

## Rebuilding

```bash
~/data_sources/venv/bin/python setup/tools/build_research_registry.py prep       # NSPL catchment, Census from Nomis, QOF by sub-ICB
~/data_sources/venv/bin/python setup/tools/build_research_registry.py generate   # writes registry_person.csv.gz and registry_condition.csv.gz
~/data_sources/venv/bin/python setup/tools/build_research_registry.py validate   # must end ALL CHECKS PASSED
```

The venv needs `pandas numpy pyarrow faker openpyxl`. The cache is in `~/data_sources/ogl/work/registry/`, separate from the banking build's.

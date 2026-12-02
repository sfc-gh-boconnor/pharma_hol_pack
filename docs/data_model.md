# Data model

One synthetic company. The master data (`PHARMA_HOL.MASTER`) holds the shared entities; every other data set joins to it on these keys.

```mermaid
erDiagram
  COMPOUND ||--o{ PROGRAMME : "developed in"
  PROGRAMME ||--o{ STUDY : runs
  STUDY ||--o{ STUDY_SITE : "runs at"
  SITE ||--o{ STUDY_SITE : hosts
  SITE ||--o{ INVESTIGATOR : employs
  COMPOUND ||--o{ PRODUCT : "made into"
  PLANT ||--o{ PRODUCT : makes
  STUDY ||--o{ DM : "enrols (research sharing)"
  DM ||--o{ AE : has
  DM ||--o{ LB : has
```

| Table | Grain | Key | Rows | Read by |
|---|---|---|---|---|
| `MASTER.COMPOUND` | compound | `COMPOUND_ID` (NVX-nnn) | 8 | all |
| `MASTER.PROGRAMME` | compound in a disease | `PROGRAMME_ID` | 8 | clinical trials |
| `MASTER.STUDY` | study | `STUDY_ID` (NOVA-nnn) | 18 | all; `RAW_DATA.STUDY` is the three with `IN_RESEARCH_SHARE` |
| `MASTER.SITE` | site | `SITE_ID` (Snn) | 48 | all; `RAW_DATA.SITE` is S01 to S12 |
| `MASTER.STUDY_SITE` | study at a site | `STUDY_SITE_ID` | 199 | clinical trials |
| `MASTER.INVESTIGATOR` | person | `INVESTIGATOR_ID` (INV-nnnnn) | 213 | clinical trials |
| `MASTER.PLANT` | plant | `PLANT_ID` (PLnn) | 5 | product costing |
| `MASTER.PRODUCT` | finished product | `PRODUCT_ID` | 10 | product costing |
| `MASTER.MARKET` | market | `MARKET_ID` | 4 | product costing |
| `RAW_DATA.DM` | trial subject | `USUBJID` | 600 | research sharing |
| `RAW_DATA.AE` | adverse event | `AESEQ_ID` | about 1,600 | research sharing |
| `RAW_DATA.LB` | lab result | `USUBJID`, `LBTESTCD`, `VISITNUM` | 9,600 | research sharing |
| `REGISTRY.REGISTRY_PERSON` | registry volunteer | `PERSON_ID` | 200,000 | REG1, GOV4, GOV5 |

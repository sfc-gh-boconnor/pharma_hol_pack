-- INDUSTRY LAYER: synthetic clinical research data for the external Iceberg sharing demo.
-- Runs as HOL_ADMIN (called by LOAD_LAB_DATA). All data is synthetic; study, drug and site names are fictional.
-- Tables are created in PHARMA_HOL.SEED; 02_publish_iceberg.sql publishes them to RAW_DATA as Iceberg tables.
-- Shapes follow CDISC SDTM domains (DM, AE, LB, EX) so the data looks familiar to clinical teams.
USE ROLE HOL_ADMIN;
USE WAREHOUSE PHARMA_SETUP_WH;
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.SEED;
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.RAW_DATA;
-- the registry file the loader copies from data/registry/ (loaded by 01b_registry_seed.sql)
CREATE STAGE IF NOT EXISTS PHARMA_HOL.SEED.REGISTRY_FILES COMMENT = 'Synthetic research registry files from the lab repo (data/registry/)';

-- Studies and sites come from the pharma master data (01a_master_data.sql): the three studies and twelve sites
-- shared with research partners, with the same columns as always
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.STUDY AS
SELECT STUDY_ID, STUDY_TITLE, THERAPEUTIC_AREA, INVESTIGATIONAL_PRODUCT, PHASE, STATUS
FROM PHARMA_HOL.MASTER.STUDY WHERE IN_RESEARCH_SHARE ORDER BY STUDY_ID;

CREATE OR REPLACE TABLE PHARMA_HOL.SEED.SITE AS
SELECT SITE_ID, COUNTRY, REGION, CITY
FROM PHARMA_HOL.MASTER.SITE WHERE IN_RESEARCH_SHARE ORDER BY SITE_ID;

-- DM: one row per subject. USUBJID is already pseudonymised; BIRTH_DATE is the sensitive column the share masks.
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.DM AS
WITH g AS (SELECT SEQ4() + 1 AS n FROM TABLE(GENERATOR(ROWCOUNT => 600)))
SELECT
    'SUBJ-' || LPAD(n::STRING, 5, '0')                                        AS USUBJID,
    CASE MOD(n, 3) WHEN 0 THEN 'NOVA-101' WHEN 1 THEN 'NOVA-202' ELSE 'NOVA-303' END AS STUDY_ID,
    -- 40% of subjects at the two UK sites (a third Cambridge, two thirds Manchester, matching their registry
    -- catchments), the rest spread evenly over the other ten. Recruitment from the registry is in 01b.
    CASE WHEN MOD(ABS(HASH(n, 'site')), 1000) < 133 THEN 'S01'
         WHEN MOD(ABS(HASH(n, 'site')), 1000) < 400 THEN 'S02'
         ELSE 'S' || LPAD((3 + MOD(ABS(HASH(n, 'site2')), 10))::STRING, 2, '0') END AS SITE_ID,
    CASE MOD(ABS(HASH(n, 'arm')), 3) WHEN 0 THEN 'Placebo' WHEN 1 THEN 'Low dose' ELSE 'High dose' END AS ARM,
    IFF(MOD(ABS(HASH(n, 'sex')), 2) = 0, 'F', 'M')                            AS SEX,
    DATEADD(DAY, -(MOD(ABS(HASH(n, 'age')), 20000) + 6570), DATE '2025-01-15') AS BIRTH_DATE,
    DATEADD(DAY, MOD(ABS(HASH(n, 'rf')), 300), DATE '2024-01-08')             AS RFSTDTC
FROM g;

-- EX: exposure, one row per subject (84-day treatment period)
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.EX AS
SELECT
    d.USUBJID,
    s.INVESTIGATIONAL_PRODUCT                                                  AS EXTRT,
    CASE d.ARM WHEN 'Placebo' THEN 0 WHEN 'Low dose' THEN 50 ELSE 100 END      AS EXDOSE,
    'mg'                                                                       AS EXDOSU,
    d.RFSTDTC                                                                  AS EXSTDTC,
    DATEADD(DAY, 84, d.RFSTDTC)                                                AS EXENDTC
FROM PHARMA_HOL.SEED.DM d
JOIN PHARMA_HOL.SEED.STUDY s ON s.STUDY_ID = d.STUDY_ID;

-- AE: adverse events, about 1,600 rows. AEDECOD is a MedDRA-style preferred term (synthetic, not licensed MedDRA content).
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.AE AS
WITH ev AS (
    SELECT SEQ4() + 1 AS n,
           'SUBJ-' || LPAD((MOD(ABS(HASH(SEQ4(), 'subj')), 600) + 1)::STRING, 5, '0') AS USUBJID,
           MOD(ABS(HASH(SEQ4(), 'term')), 10) AS term_ix,
           MOD(ABS(HASH(SEQ4(), 'sev')), 10)  AS sev_ix,
           MOD(ABS(HASH(SEQ4(), 'day')), 84)  AS day_ix,
           MOD(ABS(HASH(SEQ4(), 'rel')), 10)  AS rel_ix
    FROM TABLE(GENERATOR(ROWCOUNT => 1600))
)
SELECT
    'AE-' || LPAD(ev.n::STRING, 6, '0')                                       AS AESEQ_ID,
    ev.USUBJID,
    GET(ARRAY_CONSTRUCT('Headache', 'Nausea', 'Nasopharyngitis', 'Upper respiratory tract infection', 'Fatigue',
                        'Diarrhoea', 'Alanine aminotransferase increased', 'Rash', 'Dizziness', 'Herpes zoster'), ev.term_ix)::STRING AS AEDECOD,
    CASE WHEN ev.sev_ix < 6 THEN 'MILD' WHEN ev.sev_ix < 9 THEN 'MODERATE' ELSE 'SEVERE' END AS AESEV,
    IFF(ev.sev_ix = 9 AND ev.rel_ix < 3, 'Y', 'N')                            AS AESER,
    IFF(ev.rel_ix < 4, 'RELATED', 'NOT RELATED')                              AS AEREL,
    DATEADD(DAY, ev.day_ix, d.RFSTDTC)                                        AS AESTDTC
FROM ev
JOIN PHARMA_HOL.SEED.DM d ON d.USUBJID = ev.USUBJID;

-- LB: laboratory results, four analytes at four visits per subject (9,600 rows)
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.LB AS
WITH visits AS (
    SELECT * FROM VALUES (1, 'Baseline', 0), (2, 'Week 4', 28), (3, 'Week 8', 56), (4, 'Week 12', 84) AS t(VISITNUM, VISIT, STUDYDAY)
), tests AS (
    SELECT * FROM VALUES
        ('ALT',   'Alanine aminotransferase', 'U/L',    25.0),
        ('AST',   'Aspartate aminotransferase', 'U/L',  22.0),
        ('CREAT', 'Creatinine',               'umol/L', 75.0),
        ('HGB',   'Haemoglobin',              'g/dL',   13.5)
        AS t(LBTESTCD, LBTEST, LBSTRESU, BASELINE_VALUE)
)
SELECT
    d.USUBJID,
    t.LBTESTCD,
    t.LBTEST,
    v.VISITNUM,
    v.VISIT,
    ROUND(t.BASELINE_VALUE
          * (0.8 + MOD(ABS(HASH(d.USUBJID, t.LBTESTCD, v.VISITNUM)), 500) / 1000.0)
          * IFF(t.LBTESTCD = 'ALT' AND d.ARM = 'High dose', 1 + 0.04 * v.VISITNUM, 1), 2)::NUMBER(10, 2) AS LBSTRESN,
    t.LBSTRESU,
    DATEADD(DAY, v.STUDYDAY, d.RFSTDTC)                                       AS LBDTC
FROM PHARMA_HOL.SEED.DM d
CROSS JOIN visits v
CROSS JOIN tests t;

-- BIOSAMPLE: three samples per subject (1,800 rows). Consent flags drive the row access policy on the share.
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.BIOSAMPLE AS
WITH s AS (
    SELECT d.USUBJID, d.RFSTDTC, k.n
    FROM PHARMA_HOL.SEED.DM d
    CROSS JOIN (SELECT SEQ4() + 1 AS n FROM TABLE(GENERATOR(ROWCOUNT => 3))) k
)
SELECT
    'BS-' || LPAD(ROW_NUMBER() OVER (ORDER BY USUBJID, n)::STRING, 6, '0')    AS SAMPLE_ID,
    USUBJID,
    GET(ARRAY_CONSTRUCT('Serum', 'Plasma', 'Whole blood', 'Skin biopsy'), MOD(ABS(HASH(USUBJID, n, 'type')), 4))::STRING AS SAMPLE_TYPE,
    DATEADD(DAY, (n - 1) * 28, RFSTDTC)                                       AS COLLECTION_DATE,
    IFF(MOD(ABS(HASH(USUBJID, 'store')), 2) = 0, 'Biobank A (synthetic)', 'Biobank B (synthetic)') AS STORAGE_SITE,
    TRUE                                                                      AS CONSENT_RESEARCH_USE,
    MOD(ABS(HASH(USUBJID, 'ext')), 10) < 7                                    AS CONSENT_EXTERNAL_SHARING
FROM s;

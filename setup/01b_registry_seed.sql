-- INDUSTRY LAYER: the synthetic research registry, and the trial subjects recruited from it.
-- Runs as HOL_ADMIN (called by LOAD_LAB_DATA) after 01_seed_synthetic_data.sql and before 02_publish_iceberg.sql.
-- data/registry/registry_person.csv.gz is built offline by setup/tools/build_research_registry.py; the loader copies
-- it to @PHARMA_HOL.SEED.REGISTRY_FILES first. No row describes a real person (see data/registry/README.md).
--
-- The registry lives in PHARMA_HOL.REGISTRY, never in SEED or RAW_DATA: everything in SEED is published to RAW_DATA,
-- which partners read. Partners never receive registry rows, only aggregates through the request service.
USE ROLE HOL_ADMIN;
USE WAREHOUSE PHARMA_SETUP_WH;
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.REGISTRY COMMENT = 'Synthetic research registry and the private link to trial subjects. Not shared with partners.';

CREATE OR REPLACE FILE FORMAT PHARMA_HOL.REGISTRY.CSV_GZ
    TYPE = CSV SKIP_HEADER = 1 FIELD_OPTIONALLY_ENCLOSED_BY = '"' COMPRESSION = GZIP EMPTY_FIELD_AS_NULL = TRUE;

-- One row per person who agreed to be contacted about research. The classes in the comments match the
-- PERSONAL_DATA tag applied in 03_research_sharing.sql.
CREATE OR REPLACE TABLE PHARMA_HOL.REGISTRY.REGISTRY_PERSON (
    PERSON_ID             VARCHAR COMMENT 'Direct identifier. Registry number; trial subjects link to it only through LINKAGE.',
    FIRST_NAME            VARCHAR COMMENT 'Direct identifier (synthetic)',
    LAST_NAME             VARCHAR COMMENT 'Direct identifier (synthetic)',
    SEX                   VARCHAR COMMENT 'Quasi-identifier',
    DATE_OF_BIRTH         DATE    COMMENT 'Direct identifier (synthetic)',
    AGE                   NUMBER  COMMENT 'Quasi-identifier: age on 1 December 2026',
    EMAIL                 VARCHAR COMMENT 'Direct identifier (synthetic, example.org)',
    PHONE                 VARCHAR COMMENT 'Direct identifier (synthetic)',
    ADDRESS_LINE_1        VARCHAR COMMENT 'Direct identifier (synthetic)',
    POSTCODE              VARCHAR COMMENT 'Quasi-identifier: real UK residential postcode, not a real household',
    LOCALITY              VARCHAR COMMENT 'Quasi-identifier: local authority in the UK, Overture locality elsewhere',
    COUNTRY               VARCHAR COMMENT 'Quasi-identifier: ISO country code',
    COUNTRY_NAME          VARCHAR,
    REGION_NAME           VARCHAR COMMENT 'Quasi-identifier: English region or Wales; Overture region elsewhere',
    NEAREST_SITE_ID       VARCHAR COMMENT 'The trial site whose catchment the person lives in',
    LSOA_CODE             VARCHAR COMMENT 'Quasi-identifier: Census 2021 LSOA (UK only)',
    LOCAL_AUTHORITY_CODE  VARCHAR COMMENT 'Quasi-identifier (UK only)',
    LOCAL_AUTHORITY_NAME  VARCHAR,
    ICB_CODE              VARCHAR COMMENT 'NHS integrated care board (UK only)',
    ICB_NAME              VARCHAR,
    IMD_DECILE            NUMBER  COMMENT 'Quasi-identifier: 1 = most deprived tenth of areas in the nation (UK only)',
    ETHNIC_GROUP          VARCHAR COMMENT 'Special category: Census 2021 high-level group (UK only)',
    SMOKING_STATUS        VARCHAR COMMENT 'Special category (health): CURRENT, EX or NEVER',
    REGISTERED_ON         DATE,
    CONSENT_CONTACT       BOOLEAN COMMENT 'Consent to be contacted about studies',
    CONSENT_DATA_SHARING  BOOLEAN COMMENT 'Consent for de-identified data to be shared with research partners',
    CONSENT_SAMPLES       BOOLEAN COMMENT 'Consent to give biosamples'
) COMMENT = 'Synthetic research registry: 200,000 people, 60% within 60 km of the UK sites. Built from OGL and Overture data; no row is a real person.';
COPY INTO PHARMA_HOL.REGISTRY.REGISTRY_PERSON
    FROM @PHARMA_HOL.SEED.REGISTRY_FILES/registry_person.csv.gz
    FILE_FORMAT = (FORMAT_NAME = 'PHARMA_HOL.REGISTRY.CSV_GZ') ON_ERROR = ABORT_STATEMENT FORCE = TRUE;

-- Long-term conditions, one row per person per condition (special category data: health). Names only, no codes.
CREATE OR REPLACE TABLE PHARMA_HOL.REGISTRY.REGISTRY_CONDITION (
    PERSON_ID       VARCHAR COMMENT 'Direct identifier. Registry number',
    CONDITION       VARCHAR COMMENT 'Special category (health): long-term condition',
    DIAGNOSED_YEAR  NUMBER  COMMENT 'Special category (health): year first recorded, 2024 or earlier'
) COMMENT = 'Synthetic long-term conditions of registry people, calibrated to QOF 2024-25 by sub-ICB. No row is a real diagnosis.';
COPY INTO PHARMA_HOL.REGISTRY.REGISTRY_CONDITION
    FROM @PHARMA_HOL.SEED.REGISTRY_FILES/registry_condition.csv.gz
    FILE_FORMAT = (FORMAT_NAME = 'PHARMA_HOL.REGISTRY.CSV_GZ') ON_ERROR = ABORT_STATEMENT FORCE = TRUE;

-- Who each study can recruit: the study's own condition, an age range at screening (1 June 2024) and exclusions.
CREATE OR REPLACE TABLE PHARMA_HOL.REGISTRY.STUDY_ELIGIBILITY
    COMMENT = 'Inclusion and exclusion criteria per study, applied to the registry to find eligible people' AS
SELECT * FROM VALUES
    ('NOVA-101', 'Atopic dermatitis', NULL, 18, 75, 'Lung cancer',
     'Adults 18 to 75 with active atopic dermatitis; not with lung cancer'),
    ('NOVA-202', 'Type 2 diabetes', 'Chronic kidney disease', 40, 80, 'Lung cancer, Heart failure',
     'Adults 40 to 80 with type 2 diabetes and chronic kidney disease; not with lung cancer or heart failure'),
    ('NOVA-303', 'Lung cancer', NULL, 18, 80, NULL,
     'Adults 18 to 80 with lung cancer')
    AS t(STUDY_ID, CONDITION_1, CONDITION_2, MIN_AGE, MAX_AGE, EXCLUDE, CRITERIA);

-- Everyone who meets a study's criteria and agreed to be contacted: one row per person and study.
CREATE OR REPLACE TEMPORARY TABLE PHARMA_HOL.REGISTRY.ELIGIBLE AS
WITH c AS (SELECT PERSON_ID, ARRAY_AGG(CONDITION) AS CONDS FROM PHARMA_HOL.REGISTRY.REGISTRY_CONDITION GROUP BY PERSON_ID)
SELECT e.STUDY_ID, p.PERSON_ID, p.NEAREST_SITE_ID AS SITE_ID, p.COUNTRY, p.IMD_DECILE, p.ETHNIC_GROUP
FROM PHARMA_HOL.REGISTRY.REGISTRY_PERSON p
JOIN c ON c.PERSON_ID = p.PERSON_ID
JOIN PHARMA_HOL.REGISTRY.STUDY_ELIGIBILITY e
  ON ARRAY_CONTAINS(e.CONDITION_1::VARIANT, c.CONDS)
 AND (e.CONDITION_2 IS NULL OR ARRAY_CONTAINS(e.CONDITION_2::VARIANT, c.CONDS))
 AND NOT ARRAYS_OVERLAP(c.CONDS, COALESCE(SPLIT(e.EXCLUDE, ', '), ARRAY_CONSTRUCT()))
 AND DATEDIFF('year', p.DATE_OF_BIRTH, DATE '2024-06-01') BETWEEN e.MIN_AGE AND e.MAX_AGE
WHERE p.CONSENT_CONTACT;

-- Sites: no site recruits more than a share of its eligible people for a study (a third for the common conditions,
-- two thirds for lung cancer, where oncology trials enrol much of the eligible population). Subjects over that cap move,
-- in order, to the sites with the most room left (the UK sites first, which have the most). Studies, arms and dates
-- don't change.
CREATE OR REPLACE TEMPORARY TABLE PHARMA_HOL.REGISTRY.SITE_PLAN AS
WITH need AS (SELECT STUDY_ID, SITE_ID, COUNT(*) AS NEED FROM PHARMA_HOL.SEED.DM GROUP BY 1, 2),
cap AS (SELECT STUDY_ID, SITE_ID, FLOOR(COUNT(*) * IFF(STUDY_ID = 'NOVA-303', 2 / 3, 1 / 3)) AS CAP FROM PHARMA_HOL.REGISTRY.ELIGIBLE GROUP BY 1, 2),
s AS (
    SELECT d.USUBJID, d.STUDY_ID, d.SITE_ID,
           ROW_NUMBER() OVER (PARTITION BY d.STUDY_ID, d.SITE_ID ORDER BY d.USUBJID) AS K,
           COALESCE(c.CAP, 0) AS CAP
    FROM PHARMA_HOL.SEED.DM d LEFT JOIN cap c ON c.STUDY_ID = d.STUDY_ID AND c.SITE_ID = d.SITE_ID
),
moving AS (SELECT USUBJID, STUDY_ID, ROW_NUMBER() OVER (PARTITION BY STUDY_ID ORDER BY USUBJID) AS M FROM s WHERE K > CAP),
-- open places at each site, one row per place, ordered so the site with the most room fills first
room AS (
    SELECT c.STUDY_ID, c.SITE_ID, c.CAP - COALESCE(n.NEED, 0) AS FREE
    FROM cap c LEFT JOIN need n ON n.STUDY_ID = c.STUDY_ID AND n.SITE_ID = c.SITE_ID
    WHERE c.CAP > COALESCE(n.NEED, 0)
),
places AS (
    SELECT r.STUDY_ID, r.SITE_ID,
           ROW_NUMBER() OVER (PARTITION BY r.STUDY_ID ORDER BY g.n, r.FREE DESC, r.SITE_ID) AS M
    FROM room r JOIN (SELECT SEQ4() + 1 AS n FROM TABLE(GENERATOR(ROWCOUNT => 1000))) g ON g.n <= r.FREE
)
SELECT s.USUBJID, s.STUDY_ID, COALESCE(pl.SITE_ID, s.SITE_ID) AS SITE_ID, pl.SITE_ID IS NOT NULL AS MOVED
FROM s
LEFT JOIN moving m ON m.USUBJID = s.USUBJID
LEFT JOIN places pl ON pl.STUDY_ID = m.STUDY_ID AND pl.M = m.M;
UPDATE PHARMA_HOL.SEED.DM d SET SITE_ID = p.SITE_ID FROM PHARMA_HOL.REGISTRY.SITE_PLAN p WHERE d.USUBJID = p.USUBJID AND p.MOVED;

-- Recruitment: each subject is matched to one eligible person for their study at their site. Weighted draw without
-- replacement, deterministic (a hash replaces the random number). The weights plant the equity question for module
-- REG1: people in the two most deprived deciles, and in the smaller ethnic groups, are less likely to be recruited.
-- Rarest study first, so a person eligible for two studies is only ever recruited once.
CREATE OR REPLACE TABLE PHARMA_HOL.REGISTRY.LINKAGE (
    USUBJID VARCHAR, PERSON_ID VARCHAR, STUDY_ID VARCHAR, SITE_ID VARCHAR, CONSENTED_ON DATE
) COMMENT = 'Private link from trial subject (USUBJID) to registry person (PERSON_ID). Never granted to analysts or partners.';
EXECUTE IMMEDIATE $$
DECLARE
    st VARCHAR;
BEGIN
    FOR i IN 0 TO 2 DO
        st := CASE i WHEN 0 THEN 'NOVA-303' WHEN 1 THEN 'NOVA-202' ELSE 'NOVA-101' END;
        INSERT INTO PHARMA_HOL.REGISTRY.LINKAGE
        WITH subj AS (
            SELECT USUBJID, STUDY_ID, SITE_ID, RFSTDTC, ROW_NUMBER() OVER (PARTITION BY SITE_ID ORDER BY USUBJID) AS K
            FROM PHARMA_HOL.SEED.DM WHERE STUDY_ID = :st
        ),
        ranked AS (
            SELECT e.PERSON_ID, e.SITE_ID,
                   ROW_NUMBER() OVER (PARTITION BY e.SITE_ID ORDER BY
                       -LN((MOD(ABS(HASH(e.PERSON_ID, 'recruit')), 1000000) + 1) / 1000001.0)
                       / (CASE WHEN e.IMD_DECILE <= 2 THEN 0.45 WHEN e.IMD_DECILE <= 4 THEN 0.75 ELSE 1 END
                          * CASE WHEN e.ETHNIC_GROUP IN ('ASIAN', 'BLACK', 'MIXED', 'OTHER') THEN 0.6 ELSE 1 END), e.PERSON_ID) AS K
            FROM PHARMA_HOL.REGISTRY.ELIGIBLE e
            WHERE e.STUDY_ID = :st AND e.PERSON_ID NOT IN (SELECT PERSON_ID FROM PHARMA_HOL.REGISTRY.LINKAGE)
        )
        SELECT s.USUBJID, r.PERSON_ID, s.STUDY_ID, s.SITE_ID,
               DATEADD(DAY, -(14 + MOD(ABS(HASH(s.USUBJID, 'consent')), 30)), s.RFSTDTC)
        FROM subj s JOIN ranked r ON r.SITE_ID = s.SITE_ID AND r.K = s.K;
    END FOR;
    RETURN 'Recruited the three studies, rarest first';
END;
$$;

-- The subjects' sex and date of birth now come from the person recruited. Subject ids, studies, arms and dates are
-- unchanged, so EX, AE, LB and BIOSAMPLE stay as 01 built them.
UPDATE PHARMA_HOL.SEED.DM d
   SET SEX = p.SEX, BIRTH_DATE = p.DATE_OF_BIRTH
  FROM PHARMA_HOL.REGISTRY.LINKAGE l
  JOIN PHARMA_HOL.REGISTRY.REGISTRY_PERSON p ON p.PERSON_ID = l.PERSON_ID
 WHERE d.USUBJID = l.USUBJID;

-- MH: medical history at screening, SDTM style. One row per subject per condition, from their registry record: the
-- study's own condition is the primary indication, the rest are comorbidities. Published to RAW_DATA by 02 like DM.
CREATE OR REPLACE TABLE PHARMA_HOL.SEED.MH
    COMMENT = 'Medical history at screening (SDTM MH style): primary indication and comorbidities. Special category data.' AS
SELECT l.USUBJID,
       ROW_NUMBER() OVER (PARTITION BY l.USUBJID ORDER BY IFF(c.CONDITION IN (e.CONDITION_1, e.CONDITION_2), 0, 1), c.CONDITION) AS MHSEQ,
       c.CONDITION AS MHTERM,
       c.CONDITION AS MHDECOD,
       IFF(c.CONDITION IN (e.CONDITION_1, e.CONDITION_2), 'PRIMARY INDICATION', 'COMORBIDITY') AS MHCAT,
       DATE_FROM_PARTS(c.DIAGNOSED_YEAR, 1, 1) AS MHSTDTC
FROM PHARMA_HOL.REGISTRY.LINKAGE l
JOIN PHARMA_HOL.REGISTRY.REGISTRY_CONDITION c ON c.PERSON_ID = l.PERSON_ID
JOIN PHARMA_HOL.REGISTRY.STUDY_ELIGIBILITY e ON e.STUDY_ID = l.STUDY_ID;

-- The screening pool for recruitment analysis (module REG1) and for partners' feasibility requests: one row per person
-- and study they are eligible for, among people who agreed to their data being shared, and whether they were recruited
-- into that study. No names, contact details, dates, registry numbers or subject ids, and age only as a band. A table,
-- built here by HOL_ADMIN, because the registry's masking hides dates of birth from analysts.
-- an early build made it a view; DROP VIEW fails once it is a table, so ignore that
EXECUTE IMMEDIATE $$ BEGIN DROP VIEW IF EXISTS PHARMA_HOL.REGISTRY.RECRUITMENT_POOL; EXCEPTION WHEN OTHER THEN NULL; END; $$;
CREATE OR REPLACE TABLE PHARMA_HOL.REGISTRY.RECRUITMENT_POOL
    COMMENT = 'People eligible for each study who consented to data sharing, and whether each was recruited, without identifiers (REG1)' AS
SELECT ROW_NUMBER() OVER (ORDER BY HASH(p.PERSON_ID, e.STUDY_ID, 'pool')) AS POOL_ID,   -- a row number, not the registry number
       e.STUDY_ID, e.SITE_ID, p.COUNTRY, p.COUNTRY_NAME, p.REGION_NAME, p.IMD_DECILE, p.ETHNIC_GROUP, p.SEX,
       CASE WHEN DATEDIFF('year', p.DATE_OF_BIRTH, DATE '2024-06-01') < 30 THEN '18 to 29'
            WHEN DATEDIFF('year', p.DATE_OF_BIRTH, DATE '2024-06-01') >= 70 THEN '70 to 80'
            ELSE FLOOR(DATEDIFF('year', p.DATE_OF_BIRTH, DATE '2024-06-01') / 10) * 10 || 's' END AS AGE_BAND,
       l.USUBJID IS NOT NULL AS RECRUITED
FROM PHARMA_HOL.REGISTRY.ELIGIBLE e
JOIN PHARMA_HOL.REGISTRY.REGISTRY_PERSON p ON p.PERSON_ID = e.PERSON_ID
LEFT JOIN PHARMA_HOL.REGISTRY.LINKAGE l ON l.PERSON_ID = e.PERSON_ID AND l.STUDY_ID = e.STUDY_ID
WHERE p.CONSENT_DATA_SHARING;

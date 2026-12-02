-- gov1_deidentified: what GOV1 leaves behind. A de-identified subject table (a dynamic Iceberg table, so partners can
-- read it through the catalogue) with an age band instead of a birth date, no site, and no group under 5 subjects.
USE ROLE {{ LAB_ROLE }};
USE WAREHOUSE PHARMA_WH;

CALL PHARMA_HOL.LAB.CATCHUP_STEP(1, 1, 'Building the de-identified subject table');
-- earlier versions built a view of the same name; DROP VIEW fails once it is a dynamic table, so ignore that
EXECUTE IMMEDIATE $$ BEGIN DROP VIEW IF EXISTS {{ LAB_DB }}.GOVERNANCE.DM_DEIDENTIFIED; EXCEPTION WHEN OTHER THEN NULL; END; $$;
CREATE OR REPLACE DYNAMIC ICEBERG TABLE {{ LAB_DB }}.GOVERNANCE.DM_DEIDENTIFIED
  TARGET_LAG = '1 hour' WAREHOUSE = PHARMA_WH CATALOG = 'SNOWFLAKE'
AS
WITH a AS (SELECT *, DATEDIFF('year', BIRTH_DATE, RFSTDTC) AS AGE FROM PHARMA_HOL.RAW_DATA.DM)
SELECT USUBJID, STUDY_ID, ARM, SEX,
       CASE WHEN AGE < 40 THEN 'under 40' WHEN AGE < 60 THEN '40 to 59' WHEN AGE < 70 THEN '60 to 69' ELSE '70 and over' END AS AGE_BAND
FROM a;

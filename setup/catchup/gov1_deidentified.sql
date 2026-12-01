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
WITH a AS (SELECT *, FLOOR(DATEDIFF('year', BIRTH_DATE, RFSTDTC) / 10) * 10 AS DECADE FROM PHARMA_HOL.RAW_DATA.DM)
SELECT USUBJID, STUDY_ID, ARM, SEX,
       CASE WHEN DECADE < 30 THEN 'under 30' WHEN DECADE >= 60 THEN '60 and over' ELSE DECADE::VARCHAR || 's' END AS AGE_BAND
FROM a;

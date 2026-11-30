-- GOV1: fallback SQL for attendees who skip the Cortex Code prompt.
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;

-- Confirm the governed research tables
SELECT 'DM' AS TABLE_NAME, COUNT(*) AS ROWS, 'one row per pseudonymised subject' AS GRAIN FROM PHARMA_HOL.RAW_DATA.DM
UNION ALL
SELECT 'BIOSAMPLE', COUNT(*), 'one row per collected biosample' FROM PHARMA_HOL.RAW_DATA.BIOSAMPLE;

-- Hand the partner an age band, not a birth date
CREATE OR REPLACE VIEW PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED AS
SELECT USUBJID, STUDY_ID, SITE_ID, ARM, SEX,
       (FLOOR(DATEDIFF('year', BIRTH_DATE, RFSTDTC) / 10) * 10)::VARCHAR || 's' AS AGE_BAND
FROM PHARMA_HOL.RAW_DATA.DM;

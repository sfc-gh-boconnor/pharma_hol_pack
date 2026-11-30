-- gov1_deidentified: what GOV1 leaves behind. A de-identified subject view with an age band instead of a birth date.
USE ROLE {{ LAB_ROLE }};
USE WAREHOUSE PHARMA_WH;

CALL PHARMA_HOL.LAB.CATCHUP_STEP(1, 1, 'Building the de-identified subject view');
CREATE OR REPLACE VIEW {{ LAB_DB }}.GOVERNANCE.DM_DEIDENTIFIED AS
SELECT
    USUBJID,
    STUDY_ID,
    SITE_ID,
    ARM,
    SEX,
    (FLOOR(DATEDIFF('year', BIRTH_DATE, RFSTDTC) / 10) * 10)::VARCHAR || 's' AS AGE_BAND
FROM PHARMA_HOL.RAW_DATA.DM;

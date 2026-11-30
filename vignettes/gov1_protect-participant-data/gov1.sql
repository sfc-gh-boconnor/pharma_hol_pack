-- GOV1: fallback SQL for attendees who skip the Cortex Code prompt.
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;
SELECT 'DM' AS TABLE_NAME, COUNT(*) AS ROWS, 'one row per pseudonymised subject' AS GRAIN FROM PHARMA_HOL.RAW_DATA.DM
UNION ALL
SELECT 'BIOSAMPLE', COUNT(*), 'one row per collected biosample' FROM PHARMA_HOL.RAW_DATA.BIOSAMPLE;

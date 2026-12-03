-- Installs the partner side on its own once the base lab is READY, so provisioning (DataOps or
-- setup/provision_account.sh) doesn't wait for it. Runs as ACCOUNTADMIN, because the partner side creates users,
-- tokens, a network policy and an external access integration. Every 5 minutes it checks; once the lab is ready
-- it calls INSTALL_PARTNER_SIDE (share-demo/sql/install_partner_side.sql) and then suspends itself. It stops after
-- 3 failed runs: read SELECT * FROM TABLE(INFORMATION_SCHEMA.TASK_HISTORY(TASK_NAME => 'INSTALL_PARTNER_SIDE_TASK')).
USE ROLE ACCOUNTADMIN;
CREATE OR REPLACE TASK PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE_TASK
  WAREHOUSE = PHARMA_WH
  SCHEDULE = '5 MINUTE'
  USER_TASK_TIMEOUT_MS = 3600000
  SUSPEND_TASK_AFTER_NUM_FAILURES = 3
  COMMENT = 'Partner side of research sharing: installs once the base lab is READY, then suspends itself'
AS
EXECUTE IMMEDIATE $$
DECLARE
    result VARCHAR DEFAULT '';
BEGIN
    IF ((SELECT MAX(STATUS) FROM PHARMA_HOL.LAB.SETUP_SUMMARY) = 'READY'
        AND (SELECT COUNT(*) FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_NOTEBOOK_URL') = 0) THEN
        CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE() INTO :result;
    END IF;
    -- done, or not possible here (a non-AWS account): either way, stop checking
    IF ((SELECT COUNT(*) FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_NOTEBOOK_URL') > 0 OR STARTSWITH(:result, 'Skipped')) THEN
        ALTER TASK PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE_TASK SUSPEND;
    END IF;
    RETURN result;
END;
$$;
ALTER TASK PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE_TASK RESUME;

-- The Lab Companion's setup progress waits for the partner side from now on: this row stands in until
-- INSTALL_PARTNER_SIDE starts and logs its own steps (it replaces this row).
DELETE FROM PHARMA_HOL.LAB.DATA_LOAD_LOG WHERE SCOPE = 'PARTNER' AND RUN_ID = 'PARTNER_SCHEDULED';
INSERT INTO PHARMA_HOL.LAB.DATA_LOAD_LOG (RUN_ID, SCOPE, STEP_NO, STEP_TOTAL, STEP_NAME, STATUS)
    VALUES ('PARTNER_SCHEDULED', 'PARTNER', 1, 1, 'Partner engine and JupyterLab: start once the lab data is in', 'PENDING');

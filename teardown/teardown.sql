-- =====================================================
-- PHARMA RESEARCH DATA SHARING HOL - TEARDOWN
-- Removes everything the lab install created: the lab, the executive demo, the partner side (engine, JupyterLab,
-- partner users and tokens), the Lab Companion, the compute pools, warehouses, integrations and roles.
-- Run as ACCOUNTADMIN: paste into a Snowsight worksheet and choose Run All, or
--   snow sql -c <connection> -f teardown/teardown.sql
-- Don't run it with EXECUTE IMMEDIATE FROM the lab's Git repository: it drops that repository part way through.
-- It can't be undone. Safe to run again: everything is IF EXISTS, and a pool that is still stopping is left for
-- the next run (run it again a minute later if the last result lists one).
--
-- Shared with other labs: if another HOL lab is still in the account on this account (BANKING_HOL, BANKING_DEMO,
-- BARCLAYS_HOL, or any other database owned by HOL_ADMIN), the teardown keeps the objects those labs share: the
-- HOL_ADMIN and HOL_PARTICIPANT roles and the other HOL roles, the shared compute pools, the shared integrations and
-- the lab default-role reset. Everything pharma-specific is still removed. Remove the other lab first if you want
-- those shared objects gone too.
--
-- Kept, because the account or the event platform owns them:
--   - NOTEBOOK_POOL and the event's own database and Workspace (DataOps events create them)
--   - the SNOWFLAKE_INTELLIGENCE database
--   - the account setting INSTALL.sql made for AI models: CORTEX_ENABLED_CROSS_REGION = 'ANY_REGION'
--     (to undo it: ALTER ACCOUNT UNSET CORTEX_ENABLED_CROSS_REGION;)
--   - a test attendee you created by hand with the hol-install skill: DROP USER <name>; when you're done with it
-- To clear attendee work but keep the lab, use Facilitator > Reset attendee work instead.
-- =====================================================

USE ROLE ACCOUNTADMIN;

-- 1. Attendee work: CoWork agents attendees published and their apps, read from the lab before it goes
EXECUTE IMMEDIATE $$
BEGIN
    CALL PHARMA_HOL.LAB.RESET_ATTENDEE_WORK(FALSE);
    RETURN 'attendee work removed';
EXCEPTION
    WHEN OTHER THEN RETURN 'attendee work: nothing to remove';
END;
$$;

-- 2. Multi-user lab (setup/17): each attendee's database, roles and user
EXECUTE IMMEDIATE $$
DECLARE
    c CURSOR FOR SELECT USER_NAME, LAB_DB, LAB_ROLE FROM PHARMA_HOL.LAB.ATTENDEES;
BEGIN
    FOR a IN c DO
        EXECUTE IMMEDIATE 'DROP DATABASE IF EXISTS ' || a.LAB_DB;
        EXECUTE IMMEDIATE 'DROP ROLE IF EXISTS ' || a.LAB_ROLE;
        EXECUTE IMMEDIATE 'DROP ROLE IF EXISTS HOL_R_' || SUBSTR(a.LAB_DB, 5);
        EXECUTE IMMEDIATE 'DROP USER IF EXISTS "' || REPLACE(a.USER_NAME, '"', '""') || '"';
    END FOR;
    RETURN 'multi-user attendees removed';
EXCEPTION
    WHEN OTHER THEN RETURN 'multi-user attendees: none';
END;
$$;

-- 3. The partner side (share-demo/): services first, then the users (with their tokens) and the policy they use
DROP TASK IF EXISTS PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE_TASK;
DROP SERVICE IF EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_NOTEBOOK;
DROP SERVICE IF EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE;
DROP SERVICE IF EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_UI;           -- older installs only
DROP USER IF EXISTS PARTNER_SVC;
DROP USER IF EXISTS PARTNER_COLLAB_SVC;
DROP NETWORK POLICY IF EXISTS PARTNER_SVC_POLICY;
DROP INTEGRATION IF EXISTS PARTNER_EGRESS_EAI;
DROP INTEGRATION IF EXISTS LAB_IMAGE_COPY_EAI;

-- 4. The Lab Companion
DROP APPLICATION SERVICE IF EXISTS PHARMA_HOL.LAB.LAB_COMPANION;

-- 5. Compute pools the lab created (NOTEBOOK_POOL belongs to the event platform and stays).
-- The shared pools and the multi-user notebook pools are kept while another lab is in the account.
EXECUTE IMMEDIATE $$
DECLARE
    pools ARRAY DEFAULT ARRAY_CONSTRUCT('PHARMA_PARTNER_POOL', 'LAB_IMAGE_COPY_POOL');
    keep INTEGER DEFAULT 0;
    left_over VARCHAR DEFAULT '';
BEGIN
    SHOW DATABASES;
    keep := (SELECT COUNT(*) FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
             WHERE ("name" IN ('BANKING_HOL', 'BANKING_DEMO', 'BANKING_HOL_SETUP', 'BARCLAYS_HOL', 'BARCLAYS_HOL_SETUP')
                    OR "owner" = 'HOL_ADMIN')
               AND "name" NOT IN ('PHARMA_HOL', 'PHARMA_DEMO', 'PHARMA_HOL_SETUP'));
    IF (keep = 0) THEN
        pools := ARRAY_CAT(pools, ARRAY_CONSTRUCT('DS_TRAINING_POOL', 'HOL_COMPUTE_POOL_CPU'));
        FOR i IN 2 TO 20 DO
            pools := ARRAY_APPEND(pools, 'NOTEBOOK_POOL_' || i);     -- multi-user labs: one more per 100 attendees
        END FOR;
    END IF;
    FOR i IN 0 TO ARRAY_SIZE(pools) - 1 DO
        BEGIN
            EXECUTE IMMEDIATE 'ALTER COMPUTE POOL IF EXISTS ' || pools[i] || ' STOP ALL';
            EXECUTE IMMEDIATE 'DROP COMPUTE POOL IF EXISTS ' || pools[i];
        EXCEPTION
            WHEN OTHER THEN left_over := left_over || ' ' || pools[i];   -- still stopping
        END;
    END FOR;
    IF (keep = 0) THEN
        FOR i IN 2 TO 20 DO
            EXECUTE IMMEDIATE 'DROP ROLE IF EXISTS HOL_NB_' || i;
        END FOR;
    END IF;
    RETURN IFF(left_over = '', 'compute pools removed', 'still stopping, run teardown again in a minute:' || left_over);
END;
$$;

-- 6. Databases: the lab (its Iceberg tables, image repository, stages, tasks and secrets go with it), the executive
-- demo, the Marketplace knowledge extension and the lab's Git repository
DROP DATABASE IF EXISTS PHARMA_HOL;
DROP DATABASE IF EXISTS PHARMA_DEMO;
DROP DATABASE IF EXISTS SNOWFLAKE_DOCS_CKE;
DROP DATABASE IF EXISTS PHARMA_HOL_SETUP;

-- 7. The optional app packs (pharma-lab-build skill), if they were installed
DROP DATABASE IF EXISTS PHARMA_COSTING;
DROP DATABASE IF EXISTS CLINICAL_CRM;
DROP DATABASE IF EXISTS CLINICAL_TRIAL_DATA;
DROP INTEGRATION IF EXISTS TIP_SF_API_EAI;
DROP INTEGRATION IF EXISTS CRM_WEB_FETCH_EAI;
DROP INTEGRATION IF EXISTS CLINICAL_CRM_EMAIL;

-- 8. Warehouses, the pharma integrations, and the integrations other labs share (kept while another lab is in the account)
DROP WAREHOUSE IF EXISTS PHARMA_WH;
DROP WAREHOUSE IF EXISTS PHARMA_SETUP_WH;
DROP INTEGRATION IF EXISTS PHARMA_HOL_GITHUB;

EXECUTE IMMEDIATE $$
DECLARE
    keep INTEGER DEFAULT 0;
BEGIN
    SHOW DATABASES;
    keep := (SELECT COUNT(*) FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
             WHERE ("name" IN ('BANKING_HOL', 'BANKING_DEMO', 'BANKING_HOL_SETUP', 'BARCLAYS_HOL', 'BARCLAYS_HOL_SETUP')
                    OR "owner" = 'HOL_ADMIN')
               AND "name" NOT IN ('PHARMA_HOL', 'PHARMA_DEMO', 'PHARMA_HOL_SETUP'));
    IF (keep = 0) THEN
        DROP INTEGRATION IF EXISTS BASEMAP_ACCESS_INTEGRATION;
        DROP INTEGRATION IF EXISTS HOL_NOTEBOOK_ACCESS_INTEGRATION;
        DROP INTEGRATION IF EXISTS PYPI_ACCESS_INTEGRATION;
        DROP INTEGRATION IF EXISTS HOL_PG_SECRET_INTEGRATION;
        DROP NETWORK POLICY IF EXISTS HOL_PG_POLICY;
    END IF;
    RETURN IFF(keep = 0, 'shared integrations removed', 'shared integrations kept: another HOL lab is in this account');
END;
$$;

-- 9. Users whose default role is a lab role (INSTALL.sql makes the installer the facilitator, HOL_ADMIN) go back to PUBLIC, so
-- they can still sign in once the roles are gone. Skipped while another HOL lab is in the account, as its users need those roles.
-- Set your own back afterwards, for example:
--   ALTER USER <you> SET DEFAULT_ROLE = <your usual role>, DEFAULT_SECONDARY_ROLES = ('ALL');
EXECUTE IMMEDIATE $$
DECLARE
    moved VARCHAR DEFAULT '';
    keep INTEGER DEFAULT 0;
    rs RESULTSET;
BEGIN
    SHOW DATABASES;
    keep := (SELECT COUNT(*) FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
             WHERE ("name" IN ('BANKING_HOL', 'BANKING_DEMO', 'BANKING_HOL_SETUP', 'BARCLAYS_HOL', 'BARCLAYS_HOL_SETUP')
                    OR "owner" = 'HOL_ADMIN')
               AND "name" NOT IN ('PHARMA_HOL', 'PHARMA_DEMO', 'PHARMA_HOL_SETUP'));
    IF (keep > 0) THEN
        RETURN 'default roles kept: another HOL lab is in this account';
    END IF;
    SHOW USERS;
    rs := (SELECT "name" AS NAME FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
           WHERE "default_role" IN ('HOL_PARTICIPANT', 'HOL_ADMIN', 'HOL_RESTRICTED', 'HOL_HELPER', 'HOL_LAB_OPS', 'PARTNER_READER', 'PARTNER_COLLAB', 'REGISTRY_STEWARD'));
    FOR u IN rs DO
        EXECUTE IMMEDIATE 'ALTER USER "' || REPLACE(u.NAME, '"', '""') || '" SET DEFAULT_ROLE = PUBLIC';
        moved := moved || ' ' || u.NAME;
    END FOR;
    RETURN IFF(moved = '', 'no users had a lab default role', 'default role set to PUBLIC for:' || moved);
END;
$$;

-- 10. Roles. The HOL roles are shared with other labs, so they're kept while another lab is in the account.
DROP ROLE IF EXISTS PARTNER_READER;
DROP ROLE IF EXISTS PARTNER_COLLAB;
DROP ROLE IF EXISTS REGISTRY_STEWARD;

EXECUTE IMMEDIATE $$
DECLARE
    keep INTEGER DEFAULT 0;
BEGIN
    SHOW DATABASES;
    keep := (SELECT COUNT(*) FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
             WHERE ("name" IN ('BANKING_HOL', 'BANKING_DEMO', 'BANKING_HOL_SETUP', 'BARCLAYS_HOL', 'BARCLAYS_HOL_SETUP')
                    OR "owner" = 'HOL_ADMIN')
               AND "name" NOT IN ('PHARMA_HOL', 'PHARMA_DEMO', 'PHARMA_HOL_SETUP'));
    IF (keep = 0) THEN
        DROP ROLE IF EXISTS HOL_RESTRICTED;
        DROP ROLE IF EXISTS HOL_HELPER;
        DROP ROLE IF EXISTS HOL_LAB_OPS;
        DROP ROLE IF EXISTS HOL_PARTICIPANT;
        DROP ROLE IF EXISTS HOL_ADMIN;
    END IF;
    RETURN IFF(keep = 0, 'HOL roles removed', 'HOL roles kept: another HOL lab is in this account');
END;
$$;

-- What's left: each query should return no rows, except the HOL roles and shared pools and integrations while another lab is in the account (a pool still stopping: run teardown again in a minute)
SHOW DATABASES;
SELECT "name" AS DATABASE_LEFT FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
    WHERE "name" IN ('PHARMA_HOL', 'PHARMA_DEMO', 'PHARMA_HOL_SETUP', 'SNOWFLAKE_DOCS_CKE', 'PHARMA_COSTING', 'CLINICAL_CRM', 'CLINICAL_TRIAL_DATA');
SHOW ROLES;
SELECT "name" AS ROLE_LEFT FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
    WHERE "name" IN ('HOL_ADMIN', 'HOL_PARTICIPANT', 'HOL_RESTRICTED', 'HOL_HELPER', 'HOL_LAB_OPS', 'PARTNER_READER', 'PARTNER_COLLAB', 'REGISTRY_STEWARD');
SHOW COMPUTE POOLS;
SELECT "name" AS COMPUTE_POOL_LEFT FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
    WHERE "name" IN ('PHARMA_PARTNER_POOL', 'LAB_IMAGE_COPY_POOL', 'DS_TRAINING_POOL', 'HOL_COMPUTE_POOL_CPU') OR STARTSWITH("name", 'NOTEBOOK_POOL_');

SELECT 'Teardown complete' AS STATUS;

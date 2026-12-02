-- =====================================================
-- PHARMA HOL PACK - THE SHARED LAB WORKSPACE
-- Creates the pharma-hol-pack Workspace and fills it with the lab repo
-- (notebooks, vignettes, dbt, everything), so attendees open notebooks and
-- reference files in Snowsight. DataOps events create their own Workspace;
-- INSTALL.sql runs this for every other account. Rerun to refresh the files.
-- Run as ACCOUNTADMIN after git_repo.sql.
-- =====================================================
USE ROLE ACCOUNTADMIN;

CREATE WORKSPACE IF NOT EXISTS PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack"
    COMMENT = 'Pharma research data sharing HOL: notebooks, module files and the dbt project, shared by every attendee';

-- attendees edit and run the notebooks; HOL_ADMIN's facilitator reset puts them back to the defaults
GRANT USAGE ON DATABASE PHARMA_HOL_SETUP TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON SCHEMA PHARMA_HOL_SETUP.PUBLIC TO ROLE HOL_PARTICIPANT;
GRANT WRITE ON WORKSPACE PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack" TO ROLE HOL_PARTICIPANT;
GRANT WRITE ON WORKSPACE PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack" TO ROLE HOL_ADMIN;

-- the reset procedure and the app read where the Workspace is from here
DELETE FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'WORKSPACE';
INSERT INTO PHARMA_HOL.LAB.SETUP_CONFIG (KEY, VALUE)
    VALUES ('WORKSPACE', 'PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack"');

-- fill it from the repo and publish (COMMIT takes no message)
ALTER GIT REPOSITORY PHARMA_HOL_SETUP.PUBLIC.HOL_REPO FETCH;
ALTER WORKSPACE PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack" ADD LIVE VERSION FROM LAST;
COPY FILES INTO 'snow://workspace/PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack"/versions/live/'
    FROM @PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/;
ALTER WORKSPACE PHARMA_HOL_SETUP.PUBLIC."pharma-hol-pack" COMMIT;

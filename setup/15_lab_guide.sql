-- =====================================================
-- PHARMA HOL PACK - LAB GUIDE IN SNOWFLAKE
--
-- A Streamlit app, PHARMA_HOL.LAB.LAB_GUIDE, that shows the written lab guide
-- (guide/index.html) straight from the lab Git repository. It runs on a warehouse,
-- so it works on every account, including trials, where the Lab Companion
-- (Snowflake App Runtime) can't be deployed. Open it from Projects > Streamlit.
--
-- Needs: 00_admin_provision.sql and git_repo.sql. Run as ACCOUNTADMIN.
-- To pick up a newer guide: ALTER GIT REPOSITORY ... FETCH, then re-run this file.
-- =====================================================

USE ROLE ACCOUNTADMIN;
ALTER GIT REPOSITORY PHARMA_HOL_SETUP.PUBLIC.HOL_REPO FETCH;

USE ROLE HOL_ADMIN;
CREATE OR REPLACE STREAMLIT PHARMA_HOL.LAB.LAB_GUIDE
  FROM '@PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/guide'
  MAIN_FILE = 'streamlit_app.py'
  QUERY_WAREHOUSE = PHARMA_WH
  TITLE = 'Pharma research data sharing HOL lab guide'
  COMMENT = 'The written lab guide (guide/index.html); works on trial accounts too';

-- Viewers with only USAGE see the live version, so publish one
ALTER STREAMLIT PHARMA_HOL.LAB.LAB_GUIDE ADD LIVE VERSION FROM LAST;

GRANT USAGE ON STREAMLIT PHARMA_HOL.LAB.LAB_GUIDE TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON STREAMLIT PHARMA_HOL.LAB.LAB_GUIDE TO ROLE HOL_RESTRICTED;

DELETE FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'GUIDE';
INSERT INTO PHARMA_HOL.LAB.SETUP_CONFIG (KEY, VALUE)
  VALUES ('GUIDE', 'Projects > Streamlit > Pharma research data sharing HOL lab guide (PHARMA_HOL.LAB.LAB_GUIDE)');

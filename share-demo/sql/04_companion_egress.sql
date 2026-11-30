-- Lets the Lab Companion call the Horizon Iceberg REST catalogue on the account's public host.
-- Run as ACCOUNTADMIN after share-demo/sql/01_governance.sql and the rotate_partner_pat.sh issue step.
USE ROLE ACCOUNTADMIN;
CREATE NETWORK RULE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.COMPANION_HORIZON_RULE
  MODE = EGRESS TYPE = HOST_PORT
  VALUE_LIST = ('sfsehol-test-pharma-iceberg-share-wmdlgi.snowflakecomputing.com:443');
CREATE EXTERNAL ACCESS INTEGRATION IF NOT EXISTS COMPANION_HORIZON_EAI
  ALLOWED_NETWORK_RULES = (PHARMA_HOL.SHARE_APPS.COMPANION_HORIZON_RULE) ENABLED = TRUE
  COMMENT = 'Lab Companion research playground: calls the Horizon Iceberg REST catalogue';
GRANT USAGE ON INTEGRATION COMPANION_HORIZON_EAI TO ROLE HOL_ADMIN;

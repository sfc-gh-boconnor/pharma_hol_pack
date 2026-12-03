-- ADMIN STEP: roles and account-level grants for the research data-sharing lab.
-- Run as ACCOUNTADMIN by provision_account.sh, before the in-account setup (which runs as HOL_ADMIN).
USE ROLE ACCOUNTADMIN;
CREATE ROLE IF NOT EXISTS PARTNER_READER COMMENT = 'Read-only partner role for Horizon IRC research sharing';
GRANT ROLE PARTNER_READER TO ROLE HOL_ADMIN;
-- partner B (share-demo/sql/06_partner_b.sql gives it its user and grants); 03_research_sharing.sql revokes MH from it
CREATE ROLE IF NOT EXISTS PARTNER_COLLAB COMMENT = 'Partner B, a research collaborator: same tables as partner A, birth date as a year only';
GRANT ROLE PARTNER_COLLAB TO ROLE HOL_ADMIN;
-- 03b_data_requests.sql (as HOL_ADMIN) fills PARTNER_PRODUCTS: HOL_ADMIN owns the schema, and the future grant is made
-- here because a schema-level future grant needs MANAGE GRANTS, which HOL_ADMIN doesn't have
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.PARTNER_PRODUCTS COMMENT = 'Answers to approved partner data requests: one dynamic Iceberg table per request';
GRANT OWNERSHIP ON SCHEMA PHARMA_HOL.PARTNER_PRODUCTS TO ROLE HOL_ADMIN COPY CURRENT GRANTS;
GRANT SELECT ON FUTURE DYNAMIC TABLES IN SCHEMA PHARMA_HOL.PARTNER_PRODUCTS TO ROLE HOL_PARTICIPANT;
GRANT APPLY MASKING POLICY ON ACCOUNT TO ROLE HOL_ADMIN;
GRANT APPLY ROW ACCESS POLICY ON ACCOUNT TO ROLE HOL_ADMIN;
-- the research registry: the PERSONAL_DATA tag is applied by 03_research_sharing.sql as HOL_ADMIN, and only the
-- registry steward sees identifiers or the link from trial subjects to registry people
GRANT APPLY TAG ON ACCOUNT TO ROLE HOL_ADMIN;
CREATE ROLE IF NOT EXISTS REGISTRY_STEWARD COMMENT = 'Research registry steward: sees registry identifiers and the subject-to-person link';
GRANT ROLE REGISTRY_STEWARD TO ROLE HOL_ADMIN;
-- the executive demo's access history stop reads SNOWFLAKE.ACCOUNT_USAGE as HOL_ADMIN
GRANT DATABASE ROLE SNOWFLAKE.GOVERNANCE_VIEWER TO ROLE HOL_ADMIN;

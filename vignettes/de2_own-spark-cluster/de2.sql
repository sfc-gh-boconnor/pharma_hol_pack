-- DE2: fallback SQL for attendees who skip the Cortex Code prompt.
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;

-- Write the connection sheet for the partner
CREATE OR REPLACE TABLE PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET AS
WITH host AS (
    SELECT 'https://' || LOWER(REPLACE(CURRENT_ORGANIZATION_NAME() || '-' || CURRENT_ACCOUNT_NAME(), '_', '-'))
           || '.snowflakecomputing.com/polaris/api/catalog' AS catalog_uri
)
SELECT 'catalog_uri' AS SETTING, catalog_uri AS VALUE FROM host
UNION ALL SELECT 'warehouse', 'PHARMA_HOL'
UNION ALL SELECT 'namespace', 'RAW_DATA'
UNION ALL SELECT 'role_scope', 'session:role:PARTNER_READER'
UNION ALL SELECT 'token_endpoint', catalog_uri || '/v1/oauth/tokens' FROM host
UNION ALL SELECT 'iceberg_runtime', 'org.apache.iceberg:iceberg-spark-runtime-3.5_2.12:1.11.0'
UNION ALL SELECT 'aws_bundle', 'org.apache.iceberg:iceberg-aws-bundle:1.11.0'
UNION ALL SELECT 'credential_delegation', 'vended-credentials';

-- Check the partner role is ready
SELECT GRANTEE, TABLE_NAME, PRIVILEGE_TYPE
FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLE_PRIVILEGES
WHERE GRANTEE = 'PARTNER_READER' AND TABLE_SCHEMA = 'RAW_DATA';

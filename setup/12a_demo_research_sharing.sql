-- Executive research-sharing demo data. Synthetic only.
USE ROLE HOL_ADMIN;
USE WAREHOUSE PHARMA_WH;
CREATE DATABASE IF NOT EXISTS PHARMA_DEMO COMMENT = 'Executive research data-sharing demo';
CREATE SCHEMA IF NOT EXISTS PHARMA_DEMO.RAW_DATA;
CREATE SCHEMA IF NOT EXISTS PHARMA_DEMO.INSIGHTS;
CREATE SCHEMA IF NOT EXISTS PHARMA_DEMO.EXEC;
CREATE OR REPLACE TABLE PHARMA_DEMO.INSIGHTS.RESEARCH_ESTATE AS
SELECT 'Clinical studies' AS DOMAIN, 3 AS OBJECTS, 3 AS RECORDS, 'Study metadata and programme status' AS PURPOSE
UNION ALL SELECT 'Study participants', 1, 600, 'Pseudonymised demographics and treatment arms'
UNION ALL SELECT 'Laboratory results', 1, 9600, 'ALT, AST, creatinine and haemoglobin by visit'
UNION ALL SELECT 'Adverse events', 1, 1600, 'Synthetic safety events by severity'
UNION ALL SELECT 'Human biosamples', 1, 1800, 'Consent-aware sample metadata';
CREATE OR REPLACE TABLE PHARMA_DEMO.INSIGHTS.ENGINE_RESULTS AS
SELECT 'Snowflake' AS ENGINE, 'NOVA-101' AS STUDY_ID, 'High dose' AS ARM, 100 AS SUBJECTS, 'Same Iceberg answer' AS RESULT
UNION ALL SELECT 'Apache Spark', 'NOVA-101', 'High dose', 100, 'Same Iceberg answer'
UNION ALL SELECT 'External PyIceberg', 'NOVA-101', 'High dose', 100, 'Curated de-identified tier';
CREATE OR REPLACE TABLE PHARMA_DEMO.INSIGHTS.PRIVACY_RESULTS AS
SELECT 'Birth date' AS CONTROL, 'Masking policy' AS CONTROL_TYPE, 'Partner sees NULL' AS PARTNER_RESULT, 'Participant privacy preserved' AS OUTCOME
UNION ALL SELECT 'Biosample consent', 'Row access policy', '1,257 of 1,800 rows', 'Only externally consented samples are visible'
UNION ALL SELECT 'Partner identity', 'Least privilege', 'PARTNER_READER', 'Read-only role and expiring PAT';
CREATE OR REPLACE TABLE PHARMA_DEMO.EXEC.NEXT_STEPS AS
SELECT 1 AS STEP_NO, 'Curate the research product' AS STEP, 'Keep participant identifiers out of broad partner exports' AS DETAIL
UNION ALL SELECT 2, 'Connect more open engines', 'Spark, Trino and other Iceberg REST clients'
UNION ALL SELECT 3, 'Confirm partner identity model', 'Use PAT, OAuth or the partner platform identity provider'
UNION ALL SELECT 4, 'Extend across the business', 'Clinical operations, manufacturing and finance, on the same studies and compounds';
GRANT USAGE ON DATABASE PHARMA_DEMO TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON SCHEMA PHARMA_DEMO.INSIGHTS TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON SCHEMA PHARMA_DEMO.EXEC TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON ALL TABLES IN SCHEMA PHARMA_DEMO.INSIGHTS TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON ALL TABLES IN SCHEMA PHARMA_DEMO.EXEC TO ROLE HOL_PARTICIPANT;

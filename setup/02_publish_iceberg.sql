-- =====================================================
-- INDUSTRY HOL PACK - FACILITATOR SETUP
-- STEP 02: PUBLISH SOURCE DATA AS SNOWFLAKE-MANAGED ICEBERG TABLES
--
-- Copies every table in PHARMA_HOL.SEED into an Iceberg table in RAW_DATA on Snowflake-managed
-- storage (no external volume), read-only for attendees.
-- Iceberg supports microsecond precision only: cast TIME/TIMESTAMP columns to scale 6 in 01_seed
-- (or add a REPLACE clause here for specific tables).
-- =====================================================
USE ROLE HOL_ADMIN;
USE WAREHOUSE PHARMA_WH;
USE SCHEMA PHARMA_HOL.RAW_DATA;

DECLARE
    c CURSOR FOR SELECT TABLE_NAME FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES
                 WHERE TABLE_SCHEMA = 'SEED' AND TABLE_TYPE = 'BASE TABLE';
BEGIN
    FOR r IN c DO
        EXECUTE IMMEDIATE 'CREATE OR REPLACE ICEBERG TABLE PHARMA_HOL.RAW_DATA.' || r.TABLE_NAME
            || ' CATALOG = ''SNOWFLAKE'' AS SELECT * FROM PHARMA_HOL.SEED.' || r.TABLE_NAME;
    END FOR;
    RETURN 'Published SEED tables as Iceberg';
END;

GRANT SELECT ON ALL ICEBERG TABLES IN SCHEMA PHARMA_HOL.RAW_DATA TO ROLE HOL_PARTICIPANT;
SHOW ICEBERG TABLES IN SCHEMA PHARMA_HOL.RAW_DATA;

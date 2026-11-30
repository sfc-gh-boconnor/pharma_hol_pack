-- INDUSTRY LAYER: synthetic source data for this industry. Runs as HOL_ADMIN (called by LOAD_LAB_DATA).
-- Rules: all data synthetic; create tables in PHARMA_HOL.SEED, then 02_publish_iceberg.sql publishes them to RAW_DATA.
-- Large data: commit gzipped CSVs under data/<name>/ and add a COPY FILES step in setup/11_lab_data_loader.sql.
USE ROLE HOL_ADMIN;
USE WAREHOUSE PHARMA_SETUP_WH;
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.SEED;
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.RAW_DATA;
-- CREATE OR REPLACE TABLE PHARMA_HOL.SEED.EXAMPLE AS SELECT ... FROM TABLE(GENERATOR(ROWCOUNT => 1000));

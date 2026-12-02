-- PLATFORM LAYER: the lab's packs, by business area, and whether each is installed in this account.
-- Runs as HOL_ADMIN after 17_multi_user.sql (provision_account.sh, INSTALL.sql). The Lab Companion's home page reads
-- LAB.PACK_STATUS. The research sharing lab is built by provisioning; the apps are built by the pharma-lab-build skill
-- (.cortex/skills/pharma-lab-build), which records each app's URL in SETUP_CONFIG as <PACK_ID>_APP_URL.
USE ROLE HOL_ADMIN;

CREATE TABLE IF NOT EXISTS PHARMA_HOL.LAB.PACKS (
    PACK_ID       VARCHAR COMMENT 'RESEARCH, PROCUREMENT',
    AREA          VARCHAR COMMENT 'Business area on the home page',
    NAME          VARCHAR,
    DESCRIPTION   VARCHAR,
    DATABASE_NAME VARCHAR COMMENT 'The database that exists once the pack is built',
    SOURCE_PATH   VARCHAR COMMENT 'Where its source lives in the repo',
    BUILT_BY      VARCHAR COMMENT 'Provisioning, or the pharma-lab-build skill',
    SORT_ORDER    NUMBER
) COMMENT = 'The lab''s packs by business area';

MERGE INTO PHARMA_HOL.LAB.PACKS t USING (SELECT * FROM VALUES
    ('RESEARCH', 'Research and development', 'Research data sharing',
     'Share trial data with research partners as governed Iceberg tables, recruit fairly from a research registry and answer data requests with an ontology.',
     'PHARMA_HOL', 'core/, vignettes/', 'Provisioning', 1),
    ('PROCUREMENT', 'Supply chain and procurement', 'Procurement',
     'Coming soon: supplier spend and risk for the active substances the plants buy.',
     NULL, NULL, 'Not yet available', 2)
  AS s(PACK_ID, AREA, NAME, DESCRIPTION, DATABASE_NAME, SOURCE_PATH, BUILT_BY, SORT_ORDER)) s
ON t.PACK_ID = s.PACK_ID
WHEN MATCHED THEN UPDATE SET AREA = s.AREA, NAME = s.NAME, DESCRIPTION = s.DESCRIPTION, DATABASE_NAME = s.DATABASE_NAME,
    SOURCE_PATH = s.SOURCE_PATH, BUILT_BY = s.BUILT_BY, SORT_ORDER = s.SORT_ORDER
WHEN NOT MATCHED THEN INSERT VALUES (s.PACK_ID, s.AREA, s.NAME, s.DESCRIPTION, s.DATABASE_NAME, s.SOURCE_PATH, s.BUILT_BY, s.SORT_ORDER);

-- INSTALLED: its database exists. APP_URL: recorded by the skill after the app deploys.
CREATE OR REPLACE VIEW PHARMA_HOL.LAB.PACK_STATUS
COMMENT = 'Each pack, whether it is installed here, and its app URL'
AS
SELECT p.PACK_ID, p.AREA, p.NAME, p.DESCRIPTION, p.DATABASE_NAME, p.SOURCE_PATH, p.BUILT_BY, p.SORT_ORDER,
       p.DATABASE_NAME IS NOT NULL AND d.DATABASE_NAME IS NOT NULL AS INSTALLED,
       c.VALUE AS APP_URL
FROM PHARMA_HOL.LAB.PACKS p
LEFT JOIN PHARMA_HOL.INFORMATION_SCHEMA.DATABASES d ON d.DATABASE_NAME = p.DATABASE_NAME
LEFT JOIN PHARMA_HOL.LAB.SETUP_CONFIG c ON c.KEY = p.PACK_ID || '_APP_URL';

GRANT SELECT ON TABLE PHARMA_HOL.LAB.PACKS TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON VIEW PHARMA_HOL.LAB.PACK_STATUS TO ROLE HOL_PARTICIPANT;

-- P0: the setup itself runs from Cortex Code Desktop (skill pharma-partner-setup, script share-demo/install_partner_side.sh).
-- These read-only queries confirm the partner side is in place.
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;

-- The partner console's address
SELECT VALUE AS PARTNER_CONSOLE_URL FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_CONSOLE_URL';

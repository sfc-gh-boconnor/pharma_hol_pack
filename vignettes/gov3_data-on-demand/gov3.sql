-- GOV3: fallback SQL for attendees who skip the console and the Requests page. The steward's actions are procedures
-- from setup/03b_data_requests.sql; in the lab you play the steward, so HOL_PARTICIPANT may call them.
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;

-- Ask a question as the partner (here logged as the partner console would send it)
CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_READER', 'portal', 'How many adverse events by arm, sex and age band in NOVA-101?');

-- Review the request as the data steward
SELECT REQUEST_ID, STATUS, SPEC, FINAL_BREAKDOWNS, AGE_LEVEL, RULE_NOTES, SMALLEST_GROUP, PREVIEW
FROM PHARMA_HOL.LAB.DATA_REQUESTS ORDER BY REQUEST_ID DESC LIMIT 1;

-- Approve it for 7 days: the newest request waiting for approval
SET REQ = (SELECT MAX(REQUEST_ID) FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE STATUS = 'PENDING_APPROVAL' AND LOGGED_BY = CURRENT_USER());
CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST($REQ, 'approve', 7, 'Aggregate counts, every group at least 5 subjects');
SELECT REQUEST_ID, STATUS, TABLE_NAME, EXPIRES_AT FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE REQUEST_ID = $REQ;

-- Log a phone request the rules have to cut down, then reject it with a reason
CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_READER', 'phone', 'Can we have the birth dates of the subjects who had a severe adverse event, by site?');
SET PHONE_REQ = (SELECT MAX(REQUEST_ID) FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE CHANNEL = 'phone' AND LOGGED_BY = CURRENT_USER());
CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST($PHONE_REQ, 'reject', NULL, 'Birth dates and site-level data are never shared');

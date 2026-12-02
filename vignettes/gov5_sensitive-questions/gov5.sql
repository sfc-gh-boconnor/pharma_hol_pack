-- GOV5: fallback SQL for attendees who skip the Requests page. In the lab you play the steward, so HOL_PARTICIPANT
-- may call the request procedures (setup/03b_data_requests.sql).
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;

-- Read the rules for sensitive questions
SELECT PARTNER_LABEL, ALLOWED_MEASURES, ALLOWED_BREAKDOWNS, MIN_GROUP, REGISTRY_MIN_GROUP, MAX_QUASI
FROM PHARMA_HOL.LAB.REQUEST_RULES ORDER BY PARTNER_ROLE DESC;

-- Ask a feasibility question with too much detail (partner A)
CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_READER', 'phone',
    'How many eligible people are in the registry near our sites, by region, sex, age band and deprivation?');

-- Ask about recruitment by ethnic group (partner B)
CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_COLLAB', 'phone',
    'What share of eligible registry people were recruited into trials, by ethnic group and deprivation quintile?');
SET EQUITY_REQ = (SELECT MAX(REQUEST_ID) FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE PARTNER_ROLE = 'PARTNER_COLLAB' AND SPEC:measure::VARCHAR = 'recruited_vs_eligible' AND LOGGED_BY = CURRENT_USER());

-- Approve it with a reason (without one, approval is refused)
CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST($EQUITY_REQ, 'approve', 7, '');
CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST($EQUITY_REQ, 'approve', 7, 'Recruitment equity monitoring agreed with partner B; aggregate rates, groups of 10 or more');

-- Spot a differencing attack: the eligible counts for the same groups
CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_COLLAB', 'phone',
    'How many eligible registry people are there by ethnic group and deprivation quintile?');
SET DIFF_REQ = (SELECT MAX(REQUEST_ID) FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE PARTNER_ROLE = 'PARTNER_COLLAB' AND SPEC:measure::VARCHAR = 'eligible_people' AND LOGGED_BY = CURRENT_USER());
SELECT REQUEST_ID, STATUS, FINAL_BREAKDOWNS, RULE_NOTES FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE REQUEST_ID = $DIFF_REQ;
CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST($DIFF_REQ, 'reject', NULL, 'With the approved recruitment rates, these counts would reveal how many people were recruited in small groups');

-- Ask about health conditions (partner B)
CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_COLLAB', 'phone',
    'How many subjects in each study have each other long-term condition, such as heart disease or depression?');
SELECT REQUEST_ID, STATUS, FINAL_BREAKDOWNS, RULE_NOTES, PREVIEW FROM PHARMA_HOL.LAB.DATA_REQUESTS ORDER BY REQUEST_ID DESC LIMIT 1;

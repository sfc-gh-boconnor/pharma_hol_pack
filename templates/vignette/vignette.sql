-- {{CODE}}: fallback SQL for attendees who skip the Cortex Code prompt.
USE SECONDARY ROLES NONE;
USE ROLE HOL_PARTICIPANT;
USE WAREHOUSE PHARMA_WH;
USE DATABASE PHARMA_HOL;
-- one statement per outcome, each commented with the step title it matches

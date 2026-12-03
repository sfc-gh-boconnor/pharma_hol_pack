---
name: pharma-partner-setup
description: "Set up the research-sharing lab's partner side (module P0) with SQL only, from Cortex Code in Snowsight or Cortex Code Desktop: partners A and B and their tokens, the partner's Spark engine and the partner's JupyterLab (Python and R notebooks). The container images are copied from GitHub inside Snowflake, so no Docker, laptop build or CLI is needed. Use when the lab is already installed and an attendee is on module P0, or asks to check, start or install only the partner side, the partner engine or the partner's JupyterLab. To install the lab itself (with or without the partner side) use hol-install instead."
---

# Research-sharing lab: partner setup (P0)

Builds the partner side in **the account you are signed in to**, with SQL only:
- partner A (`PARTNER_SVC`, role `PARTNER_READER`) and partner B (`PARTNER_COLLAB_SVC`, role `PARTNER_COLLAB`), each with a 14-day token;
- the partner's Spark engine (`PARTNER_ENGINE`) and the partner's JupyterLab (`PARTNER_NOTEBOOK`), on their own compute pool;
- the network policy and egress the partner side uses.

The images come from GitHub Container Registry, copied by a job inside Snowflake (`share-demo/sql/00_copy_images.sql`). Most accounts already have all of this: the lab install adds it on its own once the lab is ready.

## Rules

- Run SQL with the SQL tool only, one statement at a time, and check each result before the next.
- Never print, paste or ask for a token or password. The install stores the tokens as Snowflake secrets without showing them.
- Stop at every **Stop** until the user answers.

## Workflow

### 1. Check the role and the lab

```sql
SELECT CURRENT_ROLE() AS ROLE_NAME, CURRENT_REGION() AS REGION;
```
- The role must be **ACCOUNTADMIN**: the partner side creates users, tokens, a network policy and an integration. If it isn't, ask the user to switch role (role selector at the bottom left of Snowsight), or to ask the facilitator. **Stop.**
- The region must start with `AWS_`. Otherwise the partner side can't run here: say so and **Stop**.

```sql
SELECT STATUS, ALL_READY FROM PHARMA_HOL.LAB.SETUP_SUMMARY;
```
| What you find | What to do |
|---|---|
| `PHARMA_HOL` doesn't exist | The lab isn't installed, and installing it adds the partner side too. Say so in one sentence, then follow the `hol-install` skill (`.snowflake/cortex/skills/hol-install/SKILL.md`) from its step 1, including its partner step. Don't ask whether to switch: its own approval step covers it. |
| `STATUS` is `RUNNING` | The lab is still loading. Check again every 2 minutes until `READY` |
| `STATUS` is `FAILED` | Show `SELECT PART, STEP_NAME, ERROR_MESSAGE FROM PHARMA_HOL.LAB.SETUP_STATUS WHERE STATUS <> 'DONE';` and **Stop** |
| `STATUS` is `READY` | Step 2 |

### 2. Is the partner side already there?

```sql
SELECT VALUE AS PARTNER_NOTEBOOK_URL FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_NOTEBOOK_URL';
```
```sql
CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('STATUS');
```
- A URL and both services listed: it's installed. If a service shows `SUSPENDED`, start both with `CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('RESUME');` (about 2 minutes). Go to step 5.
- No URL, or the procedure doesn't exist: step 3.
- If the install task is running now, wait for it instead of starting another:
  ```sql
  SELECT STATE, SCHEDULED_TIME, LEFT(ERROR_MESSAGE, 400) AS ERROR_MESSAGE FROM TABLE(PHARMA_HOL.INFORMATION_SCHEMA.TASK_HISTORY(TASK_NAME => 'INSTALL_PARTNER_SIDE_TASK')) ORDER BY SCHEDULED_TIME DESC LIMIT 3;
  ```
  `EXECUTING`: check again every 2 minutes, then go back to the start of step 2.

### 3. Get approval

Tell the user in plain words what will happen, then **Stop** until they approve:
- two partner service users, each with a token valid for 14 days;
- a compute pool (one CPU_X64_M node), a network policy and an external access integration to GitHub and this account's own host;
- the partner's Spark engine and JupyterLab, with their images copied from GitHub inside Snowflake;
- about 10 minutes, using the account's credits. The engine suspends after an idle hour; JupyterLab suspends after each lab session, or from **Facilitator > Admin > Partner services**.

### 4. Install

Create the installer and its task from the lab repository, then start the task. It runs inside Snowflake, so this session doesn't wait for it:
```sql
ALTER GIT REPOSITORY PHARMA_HOL_SETUP.PUBLIC.HOL_REPO FETCH;
```
```sql
EXECUTE IMMEDIATE FROM @PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/share-demo/sql/install_partner_side.sql;
```
```sql
EXECUTE IMMEDIATE FROM @PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/share-demo/sql/install_partner_side_task.sql;
```
```sql
EXECUTE TASK PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE_TASK;
```
Then check every 2 minutes with the `TASK_HISTORY` query from step 2:
- `SUCCEEDED`: step 5.
- `FAILED`: show the error and **Stop**. Common causes:
  - "needs an AWS account" or an external access error: the account can't run the partner side.
  - "did not start within 15 minutes": show `SHOW SERVICE CONTAINERS IN SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE;`
- Running it again is safe: it keeps everything already in place. Pass `CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE(14, TRUE);` only if the user asks for new tokens.

### 5. Report

```sql
SELECT VALUE AS PARTNER_NOTEBOOK_URL FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_NOTEBOOK_URL';
```
```sql
SELECT PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG('config', ''):status::VARCHAR AS CATALOG_HTTP;
```
```sql
SELECT (SELECT TO_VARCHAR(MAX(EXPIRES_AT), 'YYYY-MM-DD') FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS) AS PARTNER_A_TOKEN_EXPIRES,
       (SELECT TO_VARCHAR(MAX(EXPIRES_AT), 'YYYY-MM-DD') FROM PHARMA_HOL.SHARE_APPS.PARTNER_COLLAB_PAT_STATUS) AS PARTNER_B_TOKEN_EXPIRES;
```
Tell the user:
- the partner's JupyterLab address, and that it opens with the same lab login (Snowflake asks again because it's a separate app);
- the engine's catalogue test (it should be 200) and the two token expiry dates;
- to go back to the Lab Companion, open **P0** and press **Check my work**. GOV2, DE1 and DE2 open once it passes.

## Stopping points

- The role isn't ACCOUNTADMIN, or the account isn't on AWS (step 1).
- The lab's setup failed (step 1).
- Before installing anything: explicit approval (step 3).
- A failed install (step 4).

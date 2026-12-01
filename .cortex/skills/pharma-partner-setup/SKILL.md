---
name: pharma-partner-setup
description: "Set up the research-sharing lab's partner side from Cortex Code Desktop: the partner engine (Spark), the partner console, partners A and B and their tokens, with the images built by the attendee's local Docker. Installs the whole lab first if the account doesn't have it yet. Use when an attendee is on module P0, or asks to install the lab, the partner console or the partner engine."
---

# Research-sharing lab: partner setup (P0)

Builds everything the partner side of the lab needs in **the attendee's own account**:
- the partner engine (Spark and PyIceberg) and the partner console, as two services;
- partner A (`PARTNER_SVC`, role `PARTNER_READER`) and partner B (`PARTNER_COLLAB_SVC`, role `PARTNER_COLLAB`), each with a token;
- the compute pool, network policy and egress the partner side uses.

If the account has no lab yet (not a DataOps event), it installs the whole lab first.

## Rules

- Run from the root of the cloned `pharma_hol_pack` repository. Run scripts with `bash`.
- Never print, paste or ask for a token or password. The scripts store tokens as Snowflake secrets without showing them.
- Never pick the connection for the user. Ask, even if one is active.
- Stop at every **Stop** until the user answers.

## Workflow

### 1. Check this machine

Run each and report the results in one short table (tool, version or "missing"):
```bash
docker info --format '{{.ServerVersion}}'
docker buildx version
snow --version
git rev-parse --show-toplevel
```
- Docker not running or missing: tell the user to install and start **Docker Desktop** (or Colima), then run the skill again. **Stop.**
- `snow` missing: tell them to install the Snowflake CLI (`brew install snowflake-cli` on a Mac, or `pip install snowflake-cli`). **Stop.**
- Not in the repo: ask them to clone `https://github.com/sfc-gh-boconnor/pharma_hol_pack` and open that folder. **Stop.**

### 2. Choose the connection

1. Run `snow connection list` and show the names with their accounts.
2. Ask with `ask_user_question` (header "Account"): "Which connection is your lab account?" List each connection, plus **None yet: help me add one**.
3. **None yet:** ask the user to run `! snow connection add` in this chat and answer the prompts:
   - name: for example `pharma_lab`;
   - account: the account part of the lab's Snowflake URL (shown on the event page), for example `sfsehol-test_pharma_iceberg_share_abcd12`;
   - user and password: the lab login from the event page;
   - role: `ACCOUNTADMIN`;
   - authenticator: `username_password_mfa`, because lab logins use MFA. It caches the MFA approval, so the user approves once instead of on every command.
   The user types the password into the prompt themselves, never into the chat.
   - If the test asks for a passcode, the user adds `--mfa-passcode <code from their authenticator app>` to the test command.
   - If the account doesn't allow MFA token caching (each command asks again), set `ALTER ACCOUNT SET ALLOW_CLIENT_MFA_CACHING = TRUE` as ACCOUNTADMIN in Snowsight.
4. Run `snow connection test -c <connection>` and show the account, user and role.
5. Check the role can be used:
   ```bash
   snow sql -c <connection> -q "USE ROLE ACCOUNTADMIN; SELECT CURRENT_ROLE()"
   ```
   If it fails, the login can't use ACCOUNTADMIN: tell the user to ask the facilitator. **Stop.**

### 3. Work out what the account already has

```bash
snow sql -c <connection> -q "USE ROLE ACCOUNTADMIN; SELECT STATUS, ALL_READY FROM PHARMA_HOL.LAB.SETUP_SUMMARY"
snow sql -c <connection> -q "USE ROLE ACCOUNTADMIN; SHOW SERVICES IN SCHEMA PHARMA_HOL.SHARE_APPS"
```
| What you find | What to do |
|---|---|
| `PHARMA_HOL` doesn't exist | Step 4a, then 4b |
| `STATUS` is `RUNNING` | The lab is still loading (a DataOps event does this for you). Check again every 2 minutes until `READY`, then 4b |
| `STATUS` is `FAILED` | Show `SELECT PART, STEP_NAME, ERROR_MESSAGE FROM PHARMA_HOL.LAB.SETUP_STATUS WHERE STATUS <> 'DONE'` and **Stop** |
| `STATUS` is `READY` | Step 4b. If `PARTNER_ENGINE` and `PARTNER_UI` are both `RUNNING`, say the partner side is already there: 4b only checks it |

### 4. Get approval, then install

Tell the user in plain words what will happen, then **Stop** until they approve:
- **4a only:** the whole lab goes into this account first: roles, the PHARMA_HOL databases, a warehouse, the lab data, the Lab Companion and the executive demo. About 25 minutes.
- **4b:** two service users with tokens valid for 14 days, a compute pool, a network policy and an external access integration. Docker builds two images on this machine (the first build downloads about 2 GB, which is slow on conference Wi-Fi) and pushes them to the account. About 15 to 25 minutes.

#### 4a. The whole lab (only when PHARMA_HOL doesn't exist)

```bash
bash setup/provision_account.sh <connection> --wait-all
```
If it fails, show the error and **Stop**. When it finishes, continue with 4b.

#### 4b. The partner side

```bash
bash share-demo/install_partner_side.sh <connection>
```
It works in eight numbered phases and prints each one. It's safe to run again: anything already in place is kept.
- If it stops with an error, show the last lines and **Stop**. Common causes:
  - "Docker is not running": start Docker and run it again.
  - a `docker buildx` push error mentioning authentication: run `snow spcs image-registry login -c <connection>`, then run it again.
  - "did not start within 15 minutes": show `SHOW SERVICE CONTAINERS IN SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE`.
- Don't pass `--rotate` unless the user asks for new tokens.

### 5. Report

From the script's last lines:
- the partner console URL, and that it opens with the same lab login;
- the two token expiry dates;
- that the catalogue test returned status 200.

Then tell the user to go back to the Lab Companion, open **P0** and press **Check my work**. GOV2, DE1 and DE2 open once it passes.

## Stopping points

- Docker, the CLI or the repo is missing (step 1).
- The connection can't use ACCOUNTADMIN (step 2).
- The lab setup failed (step 3).
- Before installing anything: explicit approval (step 4).
- Any failed command (step 4).

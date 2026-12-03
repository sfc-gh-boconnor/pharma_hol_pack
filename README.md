# Pharma research data sharing HOL

A hands-on lab on Snowflake: share governed clinical research data with outside partners. Snowflake-managed Iceberg
tables, privacy protection, least-privilege partner access through the Horizon Iceberg REST API, partner data requests
a steward approves, and the audit trail. All data is synthetic, for a fictional company, Novara Therapeutics.

## Install

Everything installs inside the Snowflake account from this repository. Nothing is built on a laptop, and Docker isn't needed.

| Route | How | Use it for |
|---|---|---|
| Snowsight only | Paste [`INSTALL.sql`](INSTALL.sql) into a SQL worksheet as `ACCOUNTADMIN` and choose **Run All** | any account, including a trial |
| Cortex Code in Snowsight | From the Snowsight home page, or a Workspace created from this repository: ask Cortex Code to install the lab (prompt below); it follows [the hol-install skill](.snowflake/cortex/skills/hol-install/SKILL.md), runs `INSTALL.sql` step by step and checks each part, the partner side included | a guided install with checks |
| From a laptop | `bash setup/provision_account.sh <snow connection>` | your own test accounts |
| DataOps event | the event's configure pipeline runs `setup/provision_account.sh` for every account | events ([dataops-integration/](dataops-integration/README.md)) |

### From the Cortex Code interface in Snowsight

1. In Snowsight go to **AI & ML > CoCo Admin > GitHub**, choose **Enable**, then **USAGE grants > Manage** and grant it to `ACCOUNTADMIN`.
2. Switch your role to `ACCOUNTADMIN` and open Cortex Code from the home page.
3. Paste this prompt. Connect your GitHub account when Cortex Code asks.

```
Install the Pharma research data sharing hands-on lab into this account using the hol-install skill:
.snowflake/cortex/skills/hol-install/SKILL.md in https://github.com/sfc-gh-boconnor/pharma_hol_pack.
Follow it step by step, through to its last step.
```

It checks the account, asks for approval and a test attendee, then installs and checks the lab, the reference models and the partner side, images included.

**Tip:** if Cortex Code can't read the repository, use **Install on GitHub** in the connector, or the Workspace route: run `START_IN_SNOWSIGHT.sql`, create a Workspace from this repository and type `/hol-install` in its Cortex Code.

What happens:
1. About a minute of setup SQL: roles, the `PHARMA_HOL` databases, warehouses, compute pools and the lab's Git repository.
2. The lab data loads in the background (`LAB.PROVISION_LAB`, about 4 minutes), then the executive demo and the reference models build side by side (about 10 minutes more).
3. The Lab Companion builds inside Snowflake alongside the data, and its address is printed at the end.
4. About 10 minutes after the lab is ready, the partner side installs on its own (see below).

Follow progress:
```sql
SELECT * FROM PHARMA_HOL.LAB.SETUP_SUMMARY;   -- STATUS, DEMO_STATUS, MODELS_STATUS, ALL_READY
SELECT * FROM PHARMA_HOL.LAB.SETUP_STATUS;    -- one row per step, with any error
```
To restart a failed setup: `EXECUTE TASK PHARMA_HOL.LAB.PROVISION_LAB;`

Options for `provision_account.sh`:
- `--wait-all` waits for the whole setup, demo and models included.
- `--with-partner-side` also waits until the partner's JupyterLab is ready.
- `HOL_PARTNER_SIDE=0` leaves the partner side out.

**Important:** the partner side needs an AWS account with external access. On a trial the rest of the lab installs, and the partner install task stops after 3 failed runs.

## What attendees need

- A browser, and the Snowflake login from their event page (or one you create).
- Attendees work as `HOL_PARTICIPANT`. Facilitators also need `HOL_ADMIN` for the facilitator pages.
- Whoever installs with `INSTALL.sql` or `/hol-install` becomes the facilitator: default role `HOL_ADMIN` with secondary roles `ALL`. The Lab Companion and JupyterLab open, and ACCOUNTADMIN still works in Snowsight without switching role. **Make me an attendee** on the Lab Companion home page switches them to the attendee view, and **Back to facilitator** switches back.
- **Important:** don't leave ACCOUNTADMIN as anyone's default role. Snowflake refuses it at the apps' sign-in ("invalid consent request"); as a secondary role it's fine.

## The partner side

A simulated research partner, so attendees see both sides of the share in one account. It installs inside the account with `PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE` ([share-demo/README.md](share-demo/README.md)). A task, `INSTALL_PARTNER_SIDE_TASK`, runs it once the lab is ready and then suspends itself. To check it or install it by hand from Cortex Code (Snowsight or Desktop), use `/pharma-partner-setup`.

| Part | What it is |
|---|---|
| Partner A and B | service users `PARTNER_SVC` and `PARTNER_COLLAB_SVC`, roles `PARTNER_READER` and `PARTNER_COLLAB`, each with a 14-day token issued inside Snowflake |
| Spark engine (`PARTNER_ENGINE`) | Spark 3.5 and PyIceberg reading the Iceberg tables through the Horizon REST catalogue with the partner's token; the Lab Companion's Playground and External sharing demo use it |
| Partner's JupyterLab (`PARTNER_NOTEBOOK`) | notebooks that work as partner A, with Python (PySpark, PyIceberg) and R (sparklyr, ggplot2) kernels; opened from the Playground |
| Partner pool (`PHARMA_PARTNER_POOL`) | one CPU_X64_M node for both services; the partner tokens only work from this pool (network policy `PARTNER_SVC_POLICY`) |

The notebooks are in [share-demo/notebooks/](share-demo/notebooks/). The install copies them into the `LAB_CONTENT` stage, which JupyterLab mounts:
- `partner_end_to_end.ipynb`: curl, the REST API, PyIceberg and PySpark, with a pass or fail check for each
- `partner_safety_review.ipynb` and `partner_safety_review_r.ipynb`: a liver safety review as the partner, in Python and in R

The images come from GitHub Container Registry and are copied into the account by a job inside Snowflake (`share-demo/sql/00_copy_images.sql`):
- `partner-engine`, built by [.github/workflows/partner-engine-image.yml](.github/workflows/partner-engine-image.yml)
- `lab-notebook`, built in [sfc-gh-boconnor/spcs-lab-engines](https://github.com/sfc-gh-boconnor/spcs-lab-engines)

### Running costs

| Service | Suspends |
|---|---|
| Spark engine | after an idle hour; wakes on its next query (about 15 seconds) |
| JupyterLab | on the lab schedule only: Snowflake doesn't auto-suspend a service with a public endpoint |
| Both | `SLEEP_LAB` suspends them after each session, `WAKE_LAB` starts them before the next |
| Partner pool | 15 minutes after both services stop |

Facilitators can see both services and start or suspend them in the Lab Companion: **Facilitator > Admin > Partner services**. The same from SQL:
```sql
CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('STATUS');    -- or 'RESUME', 'SUSPEND'
```

### If the partner side is missing

```sql
SELECT STATE, ERROR_MESSAGE FROM TABLE(PHARMA_HOL.INFORMATION_SCHEMA.TASK_HISTORY(TASK_NAME => 'INSTALL_PARTNER_SIDE_TASK')) ORDER BY SCHEDULED_TIME DESC;
CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE();    -- as ACCOUNTADMIN: run it now; it keeps what is already in place
```

### If the partner catalogue shows an HTTP 403

The catalogue returns `403 ... IP/Token <ip> is not allowed` when the account has an account-level network policy that doesn't list the partner engine's egress range. The fix, and how to confirm the range, are in [share-demo/README.md](share-demo/README.md#the-partner-catalogue-returns-403-account-network-policy).

## Remove the lab

[`teardown/teardown.sql`](teardown/teardown.sql) removes everything the install created: the lab and executive demo databases, the partner side (services, partner users and their tokens, network policy, integrations), the Lab Companion, the compute pools, warehouses, integrations and roles, plus the optional app packs if they're there. Paste it into a Snowsight worksheet as `ACCOUNTADMIN` and choose **Run All**, or run `snow sql -c <connection> -f teardown/teardown.sql`.

- It can't be undone, and it's safe to run again. If the last results list a compute pool, it was still stopping: run it again a minute later.
- Users whose default role was a lab role (including you, after `INSTALL.sql`) are set to `PUBLIC`, so they can still sign in. Set your own default role back afterwards.
- It keeps what the account or the event platform owns: `NOTEBOOK_POOL`, the `SNOWFLAKE_INTELLIGENCE` database, the cross-region AI setting and any test attendee you created by hand.

## The framework

The pack is built on the industry HOL pack framework, first extracted from the [banking HOL pack](https://github.com/sfc-gh-boconnor/banking_hol_pack): one engine, many industries. See [docs/BUILD_A_PACK.md](docs/BUILD_A_PACK.md) for how the engine and the industry layer fit together.

| Engine (reuse as is) | Industry layer (you author) |
|---|---|
| `lab-companion/` app, `guide/`, `INSTALL.sql`, `setup/00,03-05,11,13-17`, `teardown/`, `dataops-integration/`, `.cortex/skills/` | `setup/01_seed*.sql`, `data/`, `vignettes/`, `core/`, `docs/`, `checks.ts`, `setup/catchup/`, `share-demo/` |

All data in a pack must be synthetic or openly licensed.

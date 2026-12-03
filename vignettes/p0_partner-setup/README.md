# P0: Set up the partner side

| | |
|---|---|
| **Persona** | All personas |
| **Time** | ~15 min, or ~5 min if it's already set up |
| **Prerequisites** | The base lab is ready; a role that can use `ACCOUNTADMIN` if you install it yourself |

## Business question
> A partner reads our data from outside Snowflake. What does that partner's side look like, and how does it connect?

## What you'll build
- The partner engine: a Spark and PyIceberg service that reads your Iceberg tables the way an outside partner would.
- The partner's JupyterLab: notebooks that work as the partner, in Python and R, with only the partner's token.
- Two partners with their own service users, roles and tokens: partner A (`PARTNER_READER`) and partner B (`PARTNER_COLLAB`).

**Important:** the partner engine and JupyterLab run in Snowpark Container Services inside your own account, so you can see both sides of the share. They simulate an outside partner: they connect only through the public Iceberg REST endpoint with a partner token, exactly as a partner's own Spark cluster would.

## Steps
### Check whether the partner side is already set up
Where: here in the Lab Companion
Some events set up the partner side for you. If it's there, you can skip the install.
1. Press **Check my work** below.
2. If it passes, skip to **Explore the Playground**.
3. If it fails, carry on with the next step.
**Tip:** if you run the install anyway, it finds what's already there and changes nothing.
Check: p0_partner_ready

### Install the partner side
Where: a Snowsight worksheet, as `ACCOUNTADMIN`
Everything installs inside your account from the lab repository: the images come from GitHub, so nothing is built on your laptop.
1. Open a new SQL worksheet and choose the role `ACCOUNTADMIN`.
2. Run `EXECUTE IMMEDIATE FROM @PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/share-demo/sql/install_partner_side.sql;`
3. Run `CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE();` and wait about 10 minutes.
- What it creates:
  - a compute pool for the partner services
  - two service users, each with a token valid for 14 days
  - a network policy and an external access integration
  - the partner engine and the partner's JupyterLab
**Tip:** if it stops part way, run the `CALL` again. It keeps everything that's already done.
Expect: "Partner side ready", with the JupyterLab address and the engine's catalogue test (HTTP 200).

### Explore the Playground
Where: the Lab Companion, the **Playground** tab
The Playground shows how a partner connects before you use the partner's own tools.
1. Open the **Playground** tab.
2. Read **The partner's connection**: the catalogue address and how long the partner's token is valid.
3. Under **Make the calls**, run **1. Check the catalogue**, **2. List namespaces** and **3. List tables in RAW_DATA**.
4. For each call, read the two parts:
   - the partner token being exchanged for a short-lived access token
   - the call itself, made with that access token
- The token shows as dots: it stays inside the partner engine and never reaches your browser.
Expect: each call returns HTTP 200, and **tables** lists the seven research tables.

### Open the partner's JupyterLab
Where: the **Playground** tab, then a new window
JupyterLab is the partner's own workspace. You open it with your own lab login, but every notebook in it runs as the partner, with the partner's token and role.
1. Press **Open the partner's JupyterLab**.
2. Sign in again with the **same lab username and password**. JupyterLab is a separate app, so Snowflake asks again.
3. Open `partner_end_to_end.ipynb` and choose **Run > Run All Cells**.
4. Read the last table: each check of curl, the REST API, PyIceberg and PySpark should pass.
5. Open `partner_safety_review.ipynb` (Python) or `partner_safety_review_r.ipynb` (R) for a real analysis as the partner.
**Important:** you sign in as yourself only to reach JupyterLab. Behind it, the notebooks connect as `PARTNER_SVC` with the partner's token, which is why `DM.BIRTH_DATE` is empty and `BIOSAMPLE` shows only consented samples.
Expect: every check in `partner_end_to_end.ipynb` passes.
Check: p0_partner_ready

## Check your work
Your account has a working partner side, and you know how the partner connects: a service user, a role, a token exchanged for a short-lived access token, and the Iceberg REST endpoint.

## In your organisation
The partner runs this side themselves, on their own platform. You only issue them a token with a role and a lifetime you choose. Building it here lets you see both sides of the share in one account.

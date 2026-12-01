# P0: Set up the partner side from Cortex Code Desktop

| | |
|---|---|
| **Persona** | All personas |
| **Time** | ~25 min, or ~5 min if it's already set up |
| **Prerequisites** | Docker running on your laptop, Cortex Code Desktop and the Snowflake CLI |

## Business question
> A partner reads our data from outside Snowflake. What does that partner's side look like, and how does it connect?

## What you'll build
- The partner engine: a Spark and PyIceberg service that reads your Iceberg tables the way an outside partner would.
- The partner console: the web page you'll use in GOV2, DE1 and DE2 to query as a partner.
- Two partners with their own service users, roles and tokens: partner A (`PARTNER_READER`) and partner B (`PARTNER_COLLAB`).

**Important:** the partner engine and console run in Snowpark Container Services inside your own account, so you can see both sides of the share. They simulate an outside partner: they connect only through the public Iceberg REST endpoint with a partner token, exactly as a partner's own Spark cluster would.

## Steps
### Check whether the partner side is already set up
Where: here in the Lab Companion
Some events set up the partner side for you. If it's there, you can skip the install.
1. Press **Check my work** below.
2. If it passes, skip to **Explore the Playground**.
3. If it fails, carry on with the next step.
**Tip:** if you run the setup skill anyway, it finds what's already there and changes nothing.
Check: p0_partner_ready

### Check your laptop has the tools
Where: a terminal on your laptop
The partner images are built on your laptop with Docker, then pushed into your Snowflake account.
1. Start **Docker Desktop** (or Colima) and wait until it says it's running.
2. Run `docker info` and confirm it prints a **Server Version**.
3. Run `snow --version`. If it isn't found, install the Snowflake CLI with `brew install snowflake-cli` (Mac) or `pip install snowflake-cli`.
4. Open **Cortex Code Desktop**.
**Important:** the first build downloads about 2 GB. Use a fast network if you can.
Expect: Docker shows a server version and `snow` shows a version number.

### Clone the lab repository
Where: Cortex Code Desktop
The setup skill lives in the lab's repository, so Cortex Code needs the repository open.
1. Choose **Clone repository** (or run `git clone https://github.com/sfc-gh-boconnor/pharma_hol_pack` in a terminal).
2. Open the `pharma_hol_pack` folder in Cortex Code Desktop.
Expect: the folder shows `share-demo`, `setup` and `vignettes` in the file explorer.

### Run the partner setup skill
Where: Cortex Code Desktop, in the chat panel
The skill connects to your lab account, checks what is already installed and builds only what is missing.
1. Type `/pharma-partner-setup` in the chat and press Enter.
2. When it asks for a connection, choose **None yet: help me add one** and follow its prompts. Use your lab login from the event page and the role `ACCOUNTADMIN`.
3. Type your password into the terminal prompt only, never into the chat.
4. Read what it will create, then approve.
5. Wait while it works through its eight phases. The image build is the longest step.
- What it creates:
  - a compute pool for the partner services
  - two service users, each with a token valid for 14 days
  - a network policy and an external access integration
  - the partner engine and partner console services
**Tip:** if Docker stops during the build, start it again and run the skill again. It keeps everything that's already done.
Expect: "Partner side ready", with the partner console URL and both token expiry dates.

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

### Open the partner console
Where: the **Playground** tab, then a new window
The console is the partner's workbench. You open it with your own lab login, but every query in it runs as the partner, with the partner's token and role.
1. Press **Open the partner console**.
2. Sign in again with the **same lab username and password**. The console is a separate app, so Snowflake asks again.
3. Open the **Spark admin** tab and read **Partner connection**: the endpoint, the role, the service user and the token (only its first and last characters show).
4. On the **Query** tab, run the first example.
**Important:** you sign in as yourself only to reach the console. Behind it, the partner engine connects as `PARTNER_SVC` with the partner's token, which is why the results differ from what you see in Snowflake.
Expect: the console opens, **Partner connection** shows role `PARTNER_READER`, and the example returns rows.
Check: p0_partner_ready

## Check your work
Your account has a working partner side, and you know how the partner connects: a service user, a role, a token exchanged for a short-lived access token, and the Iceberg REST endpoint.

## In your organisation
The partner runs this side themselves, on their own platform. You only issue them a token with a role and a lifetime you choose. Building it here lets you see both sides of the share in one account.

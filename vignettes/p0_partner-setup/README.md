# P0: Set up the partner side from Cortex Code Desktop

| | |
|---|---|
| **Persona** | All personas |
| **Time** | ~25 min |
| **Prerequisites** | Docker running on your laptop, Cortex Code Desktop and the Snowflake CLI |

## Business question
> A partner reads our data from outside Snowflake. What does that partner's side look like, and who sets it up?

## What you'll build
- The partner engine: a Spark and PyIceberg service that reads your Iceberg tables the way an outside partner would.
- The partner console: the web page you'll use in GOV2, DE1 and DE2 to query as a partner.
- Two partners with their own service users, roles and tokens: partner A (`PARTNER_READER`) and partner B (`PARTNER_COLLAB`).

## Steps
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

### Open the partner console
Where: the Lab Companion, the **Playground** tab
The console acts as an outside partner. You sign in with your lab login, but every query runs with the partner's token and role.
1. Open the **Playground** tab.
2. Press **Open the partner console**.
3. Sign in with your lab login if asked.
4. On the **Query** tab, run the first example.
Expect: the console opens and the example returns rows.
Check: p0_partner_ready

## Check your work
Your account now has a working partner side: a partner engine, a console and two partners with their own tokens.

## In your organisation
The partner runs this side themselves, on their own platform. You only issue them a token with a role and a lifetime you choose. Building it here lets you see both sides of the share in one account.

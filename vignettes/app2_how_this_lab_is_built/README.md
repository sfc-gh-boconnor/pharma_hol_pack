# APP2: See how this lab was built, all on Snowflake

| | |
|---|---|
| **Persona** | App Builder |
| **Time** | ~35 min |
| **Prerequisites** | Facilitator setup complete, including the lab content load (`setup/16_content.sql`): the prerequisite check below tells you. Searching needs Cortex Search in your account. |

## Business question
> Our SOPs, protocols and training sit in document systems nobody can search, and every change means a release. Can we show, using this lab as the example, a working app whose content and search live in Snowflake, governed by roles, built by an AI agent from plain-English requests and answered by an assistant?

## What you'll build
- How an AI agent built this whole pack from plain-English requests: the registry, the partner request rules and the ontology
- How one framework became this pharma pack, and how fixes travel between packs
- How the Lab Companion runs inside this account, serves a whole room and scales to hundreds of attendees
- Plain-English searches across every module and step
- Cortex Search service `APPS.LAB_GUIDE_SEARCH` over your own copy of the lab content, with a tip of your own added to it
- Cortex Agent `AGENTS.LAB_GUIDE_AGENT` that answers "where do I click?" from the lab

## Steps
### Open Cortex Code
Where: Snowsight home page, the **Home / CoCo** toggle (top left) > **CoCo**
1. At the top left of Snowsight, switch the toggle from **Home** to **CoCo**.
2. Press **New session**.
Expect: the Cortex Code screen with a **How can I help?** box

### See how an AI agent built this lab
Media: app2_built_by_agent.html | Built by the Cortex Code agent from plain-English requests: no manual coding
**Built by an AI agent, not hand-coded.** The app, the setup, the registry, the request rules, the checks and these diagrams were produced by the Cortex Code agent in the Cortex Code desktop app. A person set the direction and reviewed the results.
1. Read the figures across the top, then **How each change was made** from left to right.
2. Read **Built this way, in this pack**: three requests and what came back.
- A person asked, approved plans, tested in the Lab Companion and gave feedback. The agent wrote, ran, tested and fixed.
- **Project skills** are procedures the agent follows every time, for example how to add a Fast-forward or lay out a step.
**Tip:** lead with this. The point isn't the lab, it's that one person who knows the science and the rules, plus an agent, can build governed sharing inside Snowflake.

### See how one framework becomes many packs
Media: app2_template.html | The framework is the same in every industry pack; only the industry layer changes
**Generated, then tailored.** This pack started as a copy of the framework behind the banking lab, filled in for pharma.
1. Compare **Framework** with **Industry layer**.
2. Read **How fixes travel**.
- Multi-user, Fast-forward, search and the tests came with the framework on day one.
- The registry, the request rules and the ontology are the pharma work.

### Build your own way: get Cortex Code desktop
Where: your laptop (optional: you don't need it for the rest of this module)
1. Open the [Cortex Code desktop page](https://docs.snowflake.com/en/user-guide/cortex-code/cortex-code-desktop) and download the app for macOS or Windows.
2. Install it, open it and sign in to this account with your own user.
3. Switch the picker from **Agent** to **Plan**, ask for something small, and read the plan before you build it.
Expect: a chat panel signed in to Snowflake, and a written plan with tasks before anything is built
- This is the same app that built this lab. Plan mode is how every large change here started.
- It needs the `SNOWFLAKE.CORTEX_USER` (or `CORTEX_AGENT_USER`) database role.

### See how the lab is put together
Media: app2_architecture.html | Built by an agent, kept in Git, the account builds itself, used through the Lab Companion and the partner console
1. Read the diagram from left to right. Press **Open full size** to see it in its own tab.
- **Built by an agent, kept in Git**: every module is a README; checks, Fast-forwards and diagrams sit beside it.
- **The account builds itself**: one install links the repo, and a background task graph loads the data, the registry and the request service.
- **In Snowflake**: the lab data, the content tables and search, and the lab's own records of progress, attendees and requests.
**Tip:** swap "lab steps" for SOPs, protocols or training and the pattern is the same.

### See how one account serves a whole room
Media: app2_multi_user.html | One account, one link: each attendee gets their own space, and their own partner requests
1. Read the four numbered boxes, then **Inside the account** and **Helping a remote room**.
- Each attendee gets a sign-in, a role and a database of their own.
- Everyone acts as a steward for the same two partners, so the request rules count only their own approvals.

### See how the lab scales to a big room
Media: app2_scale.html | A notebook pool per 100 attendees, warm before each session, nothing left running after
1. Read the **Four rules**, then **Everything else grows with the room**.
- The same design runs a workshop for 20 or a hackathon for 300, with one account to govern.

### Find what the lab is made of
Where: the **CoCo** tab, in a **New session**
```prompt
Show me how this hands-on lab is stored in Snowflake, in PHARMA_HOL.CONTENT. Count the rows in MODULES, STEPS, CATCHUPS and MEDIA. List the 5 modules with the most steps (CODE, TITLE, PERSONA and the number of steps from STEPS). Then read the procedure PHARMA_HOL.CONTENT.LOAD_CONTENT(VARCHAR, BOOLEAN) with GET_DDL and explain in 5 short bullets what it does each time it runs. Only read: don't change anything in PHARMA_HOL.CONTENT.
```
Expect: 14 modules and about 80 steps, then bullets saying the procedure merges the content file from the Git repository, copies the diagram pages and refreshes the search service
Check: app2_content_explored
- The modules you follow on this page are rows in `CONTENT.MODULES`, and each numbered step is a row in `CONTENT.STEPS`.

### Search the lab in plain English
Where: the **CoCo** tab, same session
```prompt
Use SNOWFLAKE.CORTEX.SEARCH_PREVIEW on PHARMA_HOL.CONTENT.LAB_CONTENT_SEARCH to find the 5 results most like "stop a partner combining two answers to find a small group", returning SOURCE_TYPE, MODULE_CODE, STEP_NO and TITLE, filtered to AUDIENCE = 'attendee'. Then search for "protect a new table the moment it is created", filtered to SOURCE_TYPE = 'step'. Show both as tables.
```
Expect: GOV5 steps about differencing at or near the top of the first search, and the GOV4 tagging step in the second
1. Now press **Search the lab** at the top of this page (or press **/**).
2. Type the same question and open a result: it jumps to that step.

### Build your own lab search
Where: the **CoCo** tab, same session
```prompt
Copy the attendee rows of PHARMA_HOL.CONTENT.SEARCH_CHUNKS (AUDIENCE = 'attendee') into a new table PHARMA_HOL.APPS.LAB_GUIDE_CHUNKS with CHUNK_ID, SOURCE_TYPE, MODULE_CODE, MODULE_TITLE, PERSONA, STEP_NO, TITLE, MEDIA_FILE and TEXT. Then create a Cortex Search service PHARMA_HOL.APPS.LAB_GUIDE_SEARCH on TEXT over that table, with SOURCE_TYPE, MODULE_CODE and PERSONA as attributes, STEP_NO cast to text, warehouse PHARMA_WH and a target lag of 1 hour. Show the service when it's ready.
```
Expect: the table with over a hundred rows and the service showing as active within a minute or two
Check: app2_search_service
- Your copy is yours to change. The lab's own content stays read-only.

### Add a tip and find it
Where: the **CoCo** tab, same session
```prompt
Add one row to PHARMA_HOL.APPS.LAB_GUIDE_CHUNKS with CHUNK_ID 'note:1', SOURCE_TYPE 'note', MODULE_CODE 'APP2', TITLE 'My tip' and, as TEXT, a one-sentence tip of my own about running this lab: "Install the partner side the day before, so the tokens are ready". Refresh PHARMA_HOL.APPS.LAB_GUIDE_SEARCH, then search it for "prepare the partner before the session" filtered to SOURCE_TYPE = 'note' and show the result.
```
Expect: your tip comes back from the search a few seconds after the refresh
Check: app2_note_indexed
**Tip:** this is the update story. New content lands in a table, the service picks it up, and nothing is redeployed.

### Give the lab an assistant
Where: the **CoCo** tab, same session
```prompt
Create a Cortex Agent PHARMA_HOL.AGENTS.LAB_GUIDE_AGENT with display name 'Lab Guide' and one cortex_search tool called LabGuide on PHARMA_HOL.APPS.LAB_GUIDE_SEARCH (id column CHUNK_ID, title column TITLE, up to 6 results). Instructions: answer questions about this hands-on lab from the search results only; say which module and step to open (for example GOV5 step 4) and what to click, in a few short lines; if the results don't answer it, say so. Then show the agent.
```
Check: app2_agent
1. In Snowsight, open **AI > Agent Studio**.
2. Open **Lab Guide** and select the **Preview** tab.
3. Ask: **How do I reject a partner request that combines with an earlier answer?**
Expect: `LAB_GUIDE_AGENT` in `PHARMA_HOL.AGENTS`, and in Preview an answer naming GOV5 and the **Reject** button, with the search results it used
**Tip:** if the results don't cover a question, the agent says so rather than guessing.

### Read the app's own code
Where: **Projects > Workspaces**, the **pharma-hol-pack** workspace, Cortex Code sidebar
```prompt
In this workspace, read lab-companion/lib/live-content.ts, lab-companion/lib/content-search.ts and the submit function in setup/03b_data_requests.sql. Explain in plain English, for a business audience, how the Lab Companion reads its modules from PHARMA_HOL.CONTENT, how it searches them, and how a partner's question becomes a safe answer. Keep it to 6 bullets. Don't change any files.
```
Expect: bullets saying the app reads modules and checks from the content tables, searches with Cortex Search, and that a question becomes a spec from a fixed catalogue that the rules check before a steward approves it
**Important:** go back to **Home** first. Workspaces isn't on the CoCo side.

## Check your work
`PHARMA_HOL.APPS.LAB_GUIDE_SEARCH` returns your own tip, and `PHARMA_HOL.AGENTS.LAB_GUIDE_AGENT` answers questions about the lab from it.

## In your organisation
The same pattern serves SOPs, protocols, training and study manuals. Keep the source in Git or a document library, load it into Snowflake, and search or ask it under the same roles as the rest of your research data. Updates are a reload, not a release, and nothing leaves the account.

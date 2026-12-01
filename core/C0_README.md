# C0: Tour the data estate

| | |
|---|---|
| **Persona** | All personas |
| **Time** | ~20 min |
| **Prerequisites** | Facilitator setup complete |

## Business question
> What data do we have, how does it fit together, and which part do I want to work on today?

## What you'll build
- Nothing yet: you tour every data product in the account with Cortex Code, then pick where to zoom in.

## Steps
### What you're looking at
Where: here in the Lab Companion
Today's data is clinical study data published as Iceberg tables, so Snowflake and outside engines read one copy.
Media: c0_estate.html | Where the lab's data lives and who reads it
- **Open table format:** an Iceberg table is data files (Parquet) plus metadata files that list them, its schema and its history. Any engine that understands Iceberg can read it.
- **Snowflake-managed:** Snowflake writes the files and keeps the catalogue, so you manage the tables with SQL as usual.
- **One copy:** partners read the same tables through the Iceberg REST endpoint. Nothing is exported.
- **Governed:** grants and policies live in the catalogue, so they apply to every engine that asks for the data.
Expect: you can say where the tables live and how a partner would reach them.

### Open Cortex Code
Where: Snowsight home page, the **Home / CoCo** toggle (top left) > **CoCo**
1. At the top left of Snowsight, switch the toggle from **Home** to **CoCo**.
2. Press **New session**.
3. Paste each prompt in this module into the **How can I help?** box.
**Tip:** you're signed in as `HOL_PARTICIPANT`, with `PHARMA_WH` and `PHARMA_HOL` as your defaults.
Expect: the Cortex Code screen with a **How can I help?** box

### See what has been published
```prompt
List every table in PHARMA_HOL.RAW_DATA with its row count and a one-line description of what it holds. Do not ask which database to use.
```
Expect: a table of the source tables and their row counts
Check: c0_sources_published

## Check your work
Every source table is published and you have explored it.

## In your organisation
A research data product is published once, as open tables, by the team that owns it. Analysts, data scientists and outside partners then read that one copy with the tools they already use, under the same grants and policies, instead of receiving extracts that drift and can't be recalled.

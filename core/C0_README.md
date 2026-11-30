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
<!-- INDUSTRY LAYER: one paragraph tying this module to how a real Pharma & Life Sciences organisation owns its data products. -->

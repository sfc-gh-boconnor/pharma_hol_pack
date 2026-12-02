# Pathways and agendas

Every attendee does the **shared core**, then follows one pathway. Modules are self-contained: if a module needs something an earlier one builds and you skipped it, press **Fast-forward** on its page in the Lab Companion and carry on. Facilitators run the setup in advance (see the main README).

The pathways live in [core/pathways.json](../core/pathways.json); the Lab Companion and the written guide both read them from there.

## Half-day template (about 4 hours)

| Time | Block | Content |
|---|---|---|
| 0:00 | Context (15 min) | Why research data is hard to share: participant privacy, consent, partners on their own platforms. The **External sharing demo** in the Lab Companion tells the story in 10 minutes. |
| 0:15 | Shared core (40 min) | [C0 Tour the data estate](../core/C0_README.md), [C1 Explore the Iceberg data product](../core/C1_README.md) |
| 0:55 | Partner setup (25 min) | [P0 Set up the partner side](../vignettes/p0_partner-setup/), from Cortex Code Desktop (needs Docker). Skip it for the Data Protection Officer pathway. |
| 1:20 | Pathway block A (60 min) | The first modules in your pathway |
| 2:20 | Break (15 min) | |
| 2:35 | Pathway block B (60 min) | The rest of your pathway |
| 3:35 | Show and tell (15 min) | Each pathway shows one thing it built, then the **Who read what** stop of the External sharing demo shows the partner reads everyone made |
| 3:50 | Wrap-up (10 min) | What to adopt first, what's next, feedback |

## The four pathways

After C0 and C1:

### Research Data Steward
| Module | Time |
|---|---|
| [P0 Set up the partner side](../vignettes/p0_partner-setup/) | 25 |
| [GOV1 Protect participant data before sharing](../vignettes/gov1_protect-participant-data/) | 30 |
| [GOV2 Give a partner access without a Snowflake login](../vignettes/gov2_partner-access/) | 25 |
| [GOV3 Answer a partner's question on demand](../vignettes/gov3_data-on-demand/) | 30 |
| [GOV4 Protect a research registry](../vignettes/gov4_protect-a-registry/) | 30 |
| [GOV5 Answer sensitive questions safely](../vignettes/gov5_sensitive-questions/) | 30 |
| [DA2 Ask research questions in your own words](../vignettes/da2_research-semantic-view/) | 25 |

### Platform Engineer
| Module | Time |
|---|---|
| [P0 Set up the partner side](../vignettes/p0_partner-setup/) | 25 |
| [GOV1 Protect participant data before sharing](../vignettes/gov1_protect-participant-data/) | 30 |
| [GOV2 Give a partner access without a Snowflake login](../vignettes/gov2_partner-access/) | 25 |
| [GOV3 Answer a partner's question on demand](../vignettes/gov3_data-on-demand/) | 30 |
| [DE1 Prepare the shared tables for Spark](../vignettes/de1_spark-share/) | 25 |
| [DE2 Connect your own Spark cluster](../vignettes/de2_own-spark-cluster/) | 30 |
| [APP2 See how this lab was built, all on Snowflake](../vignettes/app2_how_this_lab_is_built/) | 35 |

### Partner Data Scientist
| Module | Time |
|---|---|
| [P0 Set up the partner side](../vignettes/p0_partner-setup/) | 25 |
| [DE1 Prepare the shared tables for Spark](../vignettes/de1_spark-share/) | 25 |
| [DE2 Connect your own Spark cluster](../vignettes/de2_own-spark-cluster/) | 30 |
| [DA1 Answer the partner's research question](../vignettes/da1_research-question/) | 25 |

### Data Protection Officer
| Module | Time |
|---|---|
| [GOV4 Protect a research registry](../vignettes/gov4_protect-a-registry/) | 30 |
| [GOV1 Protect participant data before sharing](../vignettes/gov1_protect-participant-data/) | 30 |
| [GOV3 Answer a partner's question on demand](../vignettes/gov3_data-on-demand/) | 30 |
| [GOV5 Answer sensitive questions safely](../vignettes/gov5_sensitive-questions/) | 30 |

## Fast-forwards

Two modules leave something later modules need. Each later module shows a **Fast-forward** button for it in the Lab Companion:

```
setup/catchup/gov1_deidentified.sql   -- skipped GOV1? the de-identified tables DE1, DA1, GOV2 and GOV3 use
setup/catchup/da2_semantic_view.sql   -- skipped DA2? PHARMA_HOL.ANALYTICS.RESEARCH_SV
```

## Use-case pathway (one outcome end to end)

For senior attendees, or a team that wants to build one story together. The Lab Companion's **By use case** tab lists it, with a link to the matching stop in the External sharing demo.

| Use case | Business | Modules, in order |
|---|---|---|
| Share governed research data with partners | Research | GOV1, GOV2, DE1, DA1 |

The list lives in [lab-companion/lib/use-cases.json](../lab-companion/lib/use-cases.json).

## Shorter formats

- **2-hour taster:** C0, C1, then GOV1 and GOV2 as a facilitator-led flow, finishing in the External sharing demo.
- **Single-pathway half day** for a homogeneous group (for example all data stewards): the core, then every module in that pathway.
- **Exec / business demo (15-30 min):** open **External sharing demo** in the Lab Companion and walk it from Share to Observe. It changes only partner B's grants and the request it logs; **Reset the demo** puts both back.
- **Between sessions:** Facilitator page > **Reset attendee work** (or `CALL PHARMA_HOL.LAB.LOAD_LAB_DATA('RESET')`) removes everything attendees built, puts the lab notebooks in the pharma-hol-pack Workspace back to the defaults and clears Check my work. It keeps the source data, the partner side and the Lab Companion. `CALL PHARMA_HOL.LAB.RESET_ATTENDEE_WORK(TRUE)` lists what it would remove without changing anything.

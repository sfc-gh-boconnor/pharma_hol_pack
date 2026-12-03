# Build a new industry HOL pack

The **framework** (Lab Companion app, install and provisioning, multi-user mode, content sync, guide
builder, `hol-*` skills) is industry-neutral. The **industry layer** is what you write per pack. Two worked
examples sit in `reference/`: `reference/pharma/` is a whole pack, and `reference/banking/` holds examples of
single files.

## 1. Generate the pack

```bash
cp pack.yaml my_pack.yaml            # names, databases, repo, GitHub org, switches
python3 tools/new_pack.py --config my_pack.yaml --out ../my_hol_pack
cd ../my_hol_pack && git init
```

| `pack.yaml` key | Fills | Notes |
|---|---|---|
| `industry` | `Pharma & Life Sciences` | Prose name |
| `pack_title` | `Pharma research data sharing HOL`, `PHARMA RESEARCH DATA SHARING HOL` | Headers, the app label, emails |
| `pack_db`, `setup_db`, `warehouse`, `setup_warehouse`, `demo_db`, `dbt_project`, `git_integration` | `PHARMA_HOL`, `PHARMA_HOL_SETUP`, ... | Account object names |
| `workspace`, `repo_name`, `github_org` | `industry-hol-*`, `pharma_hol_pack`, `sfc-gh-boconnor` | `github_org` must be set |
| `partner_pool` | `PHARMA_PARTNER_POOL` | Optional: defaults to `<SLUG>_PARTNER_POOL` |
| `demo`, `sharing` | `DEMO_ENABLED`, `SHARING_ENABLED` in `lab-companion/lib/pack.ts` | `true` or `false` |
| `reference` | | Empty for the starter content, or `pharma` to start from the whole pharma pack |

The generator copies git-tracked files only and stops if a placeholder is left.

## 2. Write the industry layer

The starter pack has one table, modules C0, C1 and DA1 and one pathway, so it installs and builds before you
change anything. Replace each file below. The pharma example is at the same path under `reference/pharma/`.

| File or folder | What to write |
|---|---|
| `setup/01_seed_synthetic_data.sql` | Synthetic source tables in `RAW_DATA`. More seed scripts as `setup/0x_*.sql`, each registered between `BEGIN INDUSTRY STEPS` and `END INDUSTRY STEPS` in `setup/11_lab_data_loader.sql` |
| `setup/<nn>_<name>_admin.sql` | Optional: account-level grants and roles the pack needs, run as ACCOUNTADMIN by `provision_account.sh` (pharma: `03a_research_sharing_admin.sql`) |
| `data/` | Optional gzipped CSVs, loaded by a `COPY FILES` step in the loader |
| `docs/data_model.md`, `docs/data_sources.md` | Tables, grain, keys, provenance. Synthetic data only |
| `core/C0_README.md`, `core/C1_README.md` and their `.sql` | The data tour for your sources |
| `core/C2_data_product_tour.md`, `core/architecture.json` | Lanes and talking points (`guide/build_guide.py` writes the diagram) |
| `core/pathways.json` | Persona pathways and their module order |
| `core/tracks.json` | Vignette folder prefix to track name, in display order |
| `vignettes/<code>_<slug>/` | `python3 tools/new_vignette.py DA2 sales_sv "Sales semantic view" "Data Analyst" 45` |
| `lab-companion/lib/checks.ts` | One `CHECKS` entry per module, `PREREQS` for dependent modules |
| `lab-companion/lib/pack.ts` | `LAB_TITLE`, `BUSINESSES`, `AREAS`, `MODEL_CODES`, `SHARED_MODULES` |
| `lab-companion/lib/welcome.ts` | The home page welcome |
| `lab-companion/lib/use-cases.json`, `data-map.ts`, `regulations.ts` | Use cases, the Data map, regulations |
| `setup/18_packs.sql` | One row per business area |
| `setup/catchup/` | Fast-forward scripts plus `catchups.json` (skill `hol-catchup`) |
| `dataops-integration/event_instructions.md` | The attendee instructions page |
| `README.md`, `pathways/README.md` | The pack's story and pathway agendas |

Module families (reuse the codes, and list each prefix in `core/tracks.json`): `C` core tour, `P` setup,
`DE` engineering, `DA` analytics, `DS` data science, `AI` agents and search, `GOV` governance, `OPS` business
users, `APP` app building. Pick the 8 to 12 that fit the industry.

Pack skills (`.cortex/skills/<slug>-*`) hold anything only this pack needs, such as building extra apps or a
partner setup. The `hol-*` skills are framework: change them in the template.

## 3. Optional: sharing and the demo

`sharing: true` turns on the Requests and Partner data tabs, and with them `share-demo/`: partner roles and
tokens through the Horizon Iceberg REST API, a Spark partner engine on Snowpark Container Services and the
laptop notebook (skill `partner-laptop-notebook`). `demo: true` turns on the external sharing demo tour.
The kit is written against the pharma tables (`reference/pharma/setup/03*_*.sql` creates them). Rewrite
its table lists, SQL and copy for your own data before switching it on.

## 4. Industry ideas

| Industry | Source data | Signature modules |
|---|---|---|
| Pharma and life sciences | `reference/pharma/`: trials, sites, participants, labs, biosamples, a research registry | Governed Iceberg sharing, masking and consent, partner requests, ontology |
| Banking | `reference/banking/` examples and the banking HOL pack | Payments 360, fraud investigation, regulation, executive demo |
| Retail and CPG | orders, stores, products, loyalty, reviews | demand forecasting, store geo, review AI SQL, promo semantic view |
| Insurance | policies, claims, adjusters, call notes | claims triage agent, fraud network, document AI on claim files |
| Telecom, manufacturing, public sector | network or sensor events, assets, citizen cases | real-time pipelines, predictive maintenance, case-handling agent |

## 5. Validate

```bash
node lab-companion/scripts/sync-content.mjs
(cd lab-companion && npx tsc --noEmit)
python3 guide/build_guide.py
```

The sync fails if a `Check:` id, `Media:` file, pathway module or vignette prefix doesn't exist. Follow
`AGENTS.md` for step format, prompt standards and dependency rules.

## 6. Install and test

`INSTALL.sql` (any account), `setup/provision_account.sh <connection>` (events) or the `hol-install` skill.
Test as `HOL_PARTICIPANT`. Installs are account changes: confirm the connection first.

## Known limits

- A generated pack doesn't follow the template: port framework fixes to existing packs by hand, or
  regenerate them from their reference.
- The sharing kit's copy and SQL are pharma's (see section 3).
- `media/` holds the clip-recording tooling only. Record clips for your own modules (skill `hol-step-clips`).
  Pharma's recorders are in `reference/pharma/media/scripts/`.

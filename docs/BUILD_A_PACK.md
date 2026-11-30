# Build a new industry HOL pack

This repo is the template. The **engine** (Lab Companion app, install and provisioning, multi-user mode, content sync, guide builder, skills) is industry-neutral. The **industry layer** is what you author per pack.

## 1. Generate the pack

```bash
cp pack.yaml my_pack.yaml            # edit names, DBs, repo and GitHub org
python3 tools/new_pack.py --config my_pack.yaml --out ../pharma_hol_pack
cd ../pharma_hol_pack && git init
```

Every `INDUSTRY_*` placeholder (database, warehouse, Workspace, repo, GitHub org) is replaced from the config.

## 2. Author the industry layer

| File or folder | What to write |
|---|---|
| `setup/01_seed_synthetic_data.sql` | Synthetic source tables in `SEED`. Add more seed scripts as `setup/0x_*.sql` and register each in `setup/11_lab_data_loader.sql` (the `INDUSTRY LAYER` comment shows the pattern) |
| `data/` | Optional gzipped CSVs, loaded by a `COPY FILES` step in the loader |
| `docs/data_model.md`, `docs/data_sources.md` | Tables, grain, keys, provenance. Synthetic data only |
| `vignettes/<code>_<slug>/` | `python3 tools/new_vignette.py DA1 aisql_feedback "AI SQL on feedback" "Data Analyst" 45` |
| `core/C0_README.md`, `core/C1_README.md` | The data tour for your sources |
| `core/pathways.json` | Persona pathways and their module order |
| `core/architecture.json`, `core/C2_data_product_tour.md` | Lanes, talking points |
| `lab-companion/lib/checks.ts` | One `CHECKS` entry per module and `PREREQS` for dependent modules |
| `setup/catchup/` | Fast-forward scripts plus `catchups.json` (skill `hol-catchup`) |
| `README.md`, `pathways/README.md` | Industry story, pathway agendas |

Recommended module families (reuse the codes): `C` core tour, `DE` engineering, `DA` analytics, `DS` data science, `AI` agents and search, `GOV` governance, `OPS` business users, `APP` app building. Pick the 8 to 12 that fit the industry.

## 3. Industry ideas

| Industry | Source data | Signature modules |
|---|---|---|
| Pharma and life sciences | trials, sites, patients (synthetic), adverse events, manufacturing batches | GxP lineage and audit, adverse-event text mining, trial-site search agent, batch quality dynamic tables |
| Retail and CPG | orders, stores, products, loyalty, reviews | demand forecasting, store geo, review AI SQL, promo semantic view |
| Insurance | policies, claims, adjusters, call notes | claims triage agent, fraud network, document AI on claim files |
| Telecom, manufacturing, public sector | network or sensor events, assets, citizen cases | real-time pipelines, predictive maintenance, case-handling agent |

## 4. Validate

```bash
cd lab-companion && node scripts/sync-content.mjs && npx tsc --noEmit
python3 ../guide/build_guide.py
```

The sync fails if a `Check:` id or `Media:` file does not exist. Follow `AGENTS.md` for step format, prompt standards and dependency rules.

## 5. Install and test

`INSTALL.sql` (any account), `setup/provision_account.sh <connection>` (events) or the `hol-install` skill. Test as `HOL_PARTICIPANT`. Deployments are account changes: confirm the connection first.

## Tailoring to an industry or customer

`reference/banking/` holds the banking pack's industry-layer files as worked examples. The `hol-new-pack` skill reads them and writes the new pack's versions in the same structure:

| Pack file (starts empty) | Banking example |
|---|---|
| `lab-companion/lib/use-cases.json` | `reference/banking/lab-companion/lib/use-cases.json` |
| `lab-companion/lib/regulations.ts` | `reference/banking/lab-companion/lib/regulations.ts` |
| `lab-companion/lib/data-map.ts` | `reference/banking/lab-companion/lib/data-map.ts` |
| Executive demo (off: `DEMO_ENABLED` in `lib/pack.ts`) | `reference/banking/lab-companion/app/`, `lib/demo.ts`, `lib/demo-stops.ts`, `reference/banking/12*_demo*.sql` |

`reference/` is not copied into generated packs; the skill reads it from this template.

## Known limits of this version

- The executive demo code (`app/demo`, `components/demo`, `lib/demo.ts`) is still banking and hidden behind `DEMO_ENABLED = false`. Rewrite it per pack or delete it.
- Some app prose (for example `components/lab/welcome.tsx`) and skills still say "bank" or "banking".
- `media/` holds the clip-recording tooling only; record clips for your own modules.

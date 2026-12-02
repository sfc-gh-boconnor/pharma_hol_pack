# Synthetic data: the standard

Every data set in this pack is synthetic, built the same way, and reproducible byte for byte. Follow these rules for any new data set (a module, an app or a demo). The `pharma-synthetic-data` skill walks through them.

## The rules

1. **One synthetic company.** Studies, compounds, programmes, sites, investigators, plants, markets, products and the sponsor's team come from the pharma master data (`data/master/`, built by `setup/tools/build_pharma_master.py`). A new data set reads those files and never invents its own copy, so NOVA-202 is the same study in research sharing, in the clinical trials app and in product costing.
2. **Built offline, once, by the lab team.** A Python builder in `setup/tools/build_<name>.py`. Attendees never run it; the account loads its committed output.
3. **Three commands.** `prep` (download and cache sources, if any), `generate` (write the files) and `validate` (check them; exit non-zero on failure and print `ALL CHECKS PASSED`). Run with `~/data_sources/venv/bin/python`.
4. **Settings at the top.** `ROOT`, `OUT = ROOT / "data/<name>"`, sources under `~/data_sources` (never committed), a date-style `SEED`, an `AS_OF` date and the sizes, each with its source in a comment.
5. **Deterministic.** All randomness from `np.random.default_rng(SEED + n)`, one stream per independent part, so changing one part leaves the rest alone. Faker is seeded (`seed_instance`). Gzip is written with `mtime=0`. Re-running `generate` must give identical files: check with `shasum`.
6. **Output.** Gzipped CSV with a header row in `data/<name>/*.csv.gz`, each file under 50 MB. Files whose names start with `_` are intermediate and never loaded.
7. **AI-written text is generated once.** Text a model writes (reports, publications, notes) is produced by the builder's own command through `AI_COMPLETE`, saved with the model name, and committed. Loading never calls a model, so every account gets the same words.
8. **Validation compares with the story.** Keys unique and joined, the master rows unchanged, distributions against their sources, the signals modules rely on (planted trends, small groups), file sizes, and the deny-list.
9. **Deny-list.** No customer or real-company names, real compound codes, real brand names, real plant towns or real people. `build_pharma_master.DENY` is the list; every builder runs `deny_hits()` over its output.
10. **People are synthetic.** Names from seeded Faker in the right locale, emails `@example.org`, no real households. Real places (cities, postcodes) only where the story needs geography.
11. **A README per data set.** `data/<name>/README.md`: what is in it, every file and column with its sensitivity, method, determinism, validation, sources and licences, and how to rebuild.
12. **Loading.** The loader (`setup/11_lab_data_loader.sql`) copies the files into a stage (`COPY FILES INTO @...`), then a seed script `COPY INTO`s typed, commented tables with `MATCH_BY_COLUMN_NAME`. Small fictional reference tables may be generated in SQL instead, with hash-based `GENERATOR` (never `RANDOM()`), so they are deterministic too.

## Data sets

| Data set | Builder | Files | Loaded by | Used by |
|---|---|---|---|---|
| Pharma master | `build_pharma_master.py` | `data/master/` | `setup/01a_master_data.sql` into `PHARMA_HOL.MASTER` | everything |
| Clinical trial data (SDTM-shaped) | in SQL (`setup/01_seed_synthetic_data.sql`) | none | the same | research sharing modules |
| Research registry | `build_research_registry.py` | `data/registry/` | `setup/01b_registry_seed.sql` | REG1, GOV4, GOV5 |
| Clinical trials app | `build_clinical_crm.py` (source: the app's original snapshot, renamed) | `data/clinical_crm/` | `apps/clinical-trials/backend/setup/setup.py` | the app, CLN1 |
| Product costing app | `build_product_costing.py` (runs the app's cost model) | `data/product_costing/` | `apps/product-costing/sql/02_load_data.sql` | the app, FIN1 |
| Bill of materials | `build_bom.py` (splits the costing app's May 2026 cost by component) | `data/product_costing/bom_component.csv.gz` | `apps/product-costing/sql/12_bom.sql` | the executive tour |

## Adding a data set

1. Copy the shape of `build_pharma_master.py`: constants, `frames()`, `generate()`, `validate()`, `write_gz()`.
2. Read the master files with `pandas.read_csv(ROOT / "data/master/<file>.csv.gz")`; never re-type their rows.
3. Generate, validate, and run `generate` twice to prove the files don't change.
4. Write `data/<name>/README.md`.
5. Add loader steps and a seed script, then a row to the table above.

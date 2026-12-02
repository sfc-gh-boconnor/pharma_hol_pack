---
name: pharma-synthetic-data
description: "Create or change a synthetic data set for the pharma pack the standard way: a seeded Python builder that reads the pharma master data, writes gzipped CSV to data/<name>/, validates it and is loaded by a seed script. Use for: new data set, more rows, a new study or site, regenerate data, AI-written text for a data set, check data is deterministic, deny-list scan. Triggers: synthetic data, generate data, build data, master data, new study, new compound, regenerate, deny list."
---

# Pharma synthetic data

Read `docs/SYNTHETIC_DATA.md` first: it is the standard. This skill is the procedure.

## New or changed data set

1. **Start from the master.** If the change is a new study, compound, site, investigator, plant or product, edit `setup/tools/build_pharma_master.py` (constants at the top), never a downstream builder. Keep NOVA-101/202/303 and S01–S12 exactly as they are: the research modules' checks depend on them.
2. **Write or edit the builder** `setup/tools/build_<name>.py` with the same shape as `build_pharma_master.py`: constants, `frames()`, `generate()`, `validate()`, `write_gz()` (gzip `mtime=0`). Read master files with `pd.read_csv(ROOT / "data/master/<file>.csv.gz", keep_default_na=False)`. One `np.random.default_rng(SEED + n)` per independent part; seed every Faker instance.
3. **AI-written text** goes in its own command (`text`), calls `AI_COMPLETE` through the `snow sql` CLI on a connection the user names, saves the model name with each row, and writes `data/<name>/<file>.csv.gz`. **Stop and ask** before running it: it spends credits. Never call a model at load time.
4. **Generate, then prove determinism:**
   ```bash
   ~/data_sources/venv/bin/python setup/tools/build_<name>.py generate
   shasum data/<name>/*.gz > /tmp/a && ~/data_sources/venv/bin/python setup/tools/build_<name>.py generate && shasum data/<name>/*.gz | diff - /tmp/a && echo IDENTICAL
   ~/data_sources/venv/bin/python setup/tools/build_<name>.py validate
   ```
5. **Validate** must cover keys, joins to the master, the story's signals, file sizes under 50 MB, and the deny-list (`from build_pharma_master import deny_hits`).
6. **Document** in `data/<name>/README.md` (files, columns, sensitivity, method, sources, licences, rebuild) and add the row to the table in `docs/SYNTHETIC_DATA.md`.
7. **Load:** loader steps in `setup/11_lab_data_loader.sql` (stage, `COPY FILES`, seed script) and a seed script with typed, commented tables loaded with `MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE`.

## When the master changes
Rebuild every builder downstream of it (the table in `docs/SYNTHETIC_DATA.md`), re-run their `validate`, and re-check the Expect lines and checks of the modules that read them (`setup/tools/e2e_run.sh`).

## Stopping points
- Before the AI text command (credits).
- Before loading into an account (confirm the connection).
- Before changing any NOVA-101/202/303 or S01–S12 row (the research modules depend on them).

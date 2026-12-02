# Clinical trials app data

Everything the clinical trials app reads: its CRM (`CLINICAL_CRM`, 76 tables) and the trial data (`CLINICAL_TRIAL_DATA`, 24 tables). One gzipped CSV per table, named `<database>.<schema>.<table>.csv.gz`, with `manifest.json` (row counts, columns and types). Built by `setup/tools/build_clinical_crm.py`; loaded by `apps/clinical-trials/backend/setup/setup.py` with the load SQL the builder writes (`backend/setup/30_load_data.sql` and `trial_data/30_load_data.sql`).

## Source and method
- **Source:** the app's original synthetic snapshot (parquet), kept outside the repo in `~/data_sources/clinical_crm_snapshot` (see `data/master/README.md`, Sources). Like the research registry's downloads, it is an input, not output.
- **Onto the lab's company:** every value and every table and column name goes through `setup/tools/pharma_names.py`:
  - study ids onto the master's `NOVA-nnn`; the app's atopic dermatitis, type 2 diabetes and lung cancer studies are NOVA-101, NOVA-202 and NOVA-303, and take the research-sharing title and phase (the app keeps its own status for NOVA-101: screening);
  - product and molecule names onto the master's compounds (for example glifenor, NVX-202);
  - the original sponsor onto Novara Therapeutics, its trial AI platform onto TIP, its CTMS and CRM onto the Study CTMS and Field CRM, and real competitor companies onto fictional ones.
- **AI-written text** (investigator briefs, notes, trial reports, publications, the leadership brief) was generated once by the app's own pipeline. It is carried over, renamed; loading never calls a model.
- **Models:** the three trained XGBoost models are copied with renamed feature names (`build_clinical_crm.py models`); their predictions are checked to be identical, so every stored score still matches.
- **Semi-structured columns** (ARRAY, OBJECT, VARIANT) are JSON text in the CSV, parsed back by the load SQL. `\N` is NULL; an empty field is an empty string.

## Sensitivity
Synthetic personal data only: investigator, coordinator and team names, `example.org` emails, phone numbers in reserved ranges. Nothing refers to a real person, company or product.

## Validation
`validate` checks row counts against the manifest, that every study, study-site, investigator and programme is in the master, that NOVA-101/202/303 carry the research title and phase, that no table or column is named after the original sponsor or its platform, the deny-list, and file sizes. Re-running `generate` gives identical files.

## Rebuild
```bash
~/data_sources/venv/bin/python setup/tools/build_pharma_master.py generate     # first, if the master changed
~/data_sources/venv/bin/python setup/tools/build_clinical_crm.py generate
~/data_sources/venv/bin/python setup/tools/build_clinical_crm.py validate
```

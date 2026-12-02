# Pharma master data

The one synthetic company every part of the lab reads: research sharing, the clinical trials app and the product costing app. Built by `setup/tools/build_pharma_master.py` (seed 20261202), loaded into `PHARMA_HOL.MASTER` by `setup/01a_master_data.sql`. See [docs/SYNTHETIC_DATA.md](../../docs/SYNTHETIC_DATA.md).

The company is **Novara Therapeutics** (fictional). Everything is fictional or synthetic: compound codes, generic names, programmes, studies, institutions, people and plants. Cities and countries are real.

| File | Rows | What | Sensitivity |
|---|---|---|---|
| `compound.csv.gz` | 10 | NVX-101 to NVX-919: generic name, modality, therapeutic area, mechanism | none |
| `programme.csv.gz` | 16 | One compound in one disease (`PRG-...`) | none |
| `study.csv.gz` | 50 | Every study: early phase, completed, enrolling, planned. `IN_RESEARCH_SHARE` marks NOVA-101, NOVA-202 and NOVA-303, which never change. `APP_STUDY_ID` is the key in the app's original data | none |
| `site.csv.gz` | 202 | S01 to S12 are the research-sharing sites (unchanged); `INS-` rows are the institutions in the clinical trials app | none |
| `study_site.csv.gz` | 232 | Which site runs which study, and its principal investigator. `SOURCE` says whether the row is a research-sharing site or a site in the app | none |
| `investigator.csv.gz` | 202 | Investigators at those sites | synthetic personal data (names, `example.org` emails) |
| `plant.csv.gz` | 5 | Fictional manufacturing plants in real countries | none |
| `market.csv.gz` | 4 | United States, Europe, Japan, emerging markets | none |
| `product.csv.gz` | 10 | Finished products the finance team costs; the costing app's material number is `PRODUCT_ID-FIN` | none |
| `substance.csv.gz` | 4 | Active substances made for those products (`COMPOUND_ID-API`) | none |
| `sponsor_team.csv.gz` | 47 | The sponsor's clinical team: CRAs, site engagement leads, medical, development, commercial | synthetic personal data |

## How the parts link
- **Studies:** NOVA-202 in partner data sharing (`PHARMA_HOL.RAW_DATA.STUDY`) is NOVA-202 in the clinical trials app, and its compound NVX-202 (glifenor) is the product the costing app costs as `NVX-202-C25-FIN` and `NVX-202-T20-FIN`.
- **Sites:** the research studies run at S01 to S12 (the shared subject data). In the clinical trials app the same studies also have the app's own site network (`SOURCE = 'Clinical trials app'`): that is where the CRM's site engagement happens. They are separate sites, so a site-level join between the two finds no overlap; join on `STUDY_ID`.
- **Phase and status:** for NOVA-101, NOVA-202 and NOVA-303 the research rows win here and give the app their titles and phases (NOVA-303 is phase 2 in both). Status is the one difference: the research share's NOVA-101 is completed, while in the app it is still screening sites, because a completed study there needs an outcome and publications the app's data doesn't have.

## Sources
- The research-sharing rows, compounds, plants, markets and products are constants in the builder.
- The rest of the portfolio (programmes, the other studies, institutions, investigators and the sponsor's team) comes from the clinical trials app's original synthetic snapshot, renamed onto the lab's names by `setup/tools/pharma_names.py` (fictional products, sponsor and competitors). The snapshot isn't committed: put its `crm/` and `trial/` parquet folders in `~/data_sources/clinical_crm_snapshot` (or set `CLINICAL_SNAPSHOT`).
- Research-site principal investigators are seeded Faker names in the site's locale.

## Method and determinism
Re-running `generate` gives identical files: constants, a fixed snapshot, a deterministic rename and seeded Faker. `validate` checks the fixed rows, keys, joins, that each research study runs at S01 to S12, that NOVA-101/202/303 are the app's atopic dermatitis, diabetes and lung cancer studies, emails, and the deny-list.

## Rebuild
```bash
~/data_sources/venv/bin/python setup/tools/build_pharma_master.py generate
~/data_sources/venv/bin/python setup/tools/build_pharma_master.py validate
```
Changing it changes every data set built on it: rebuild those too (`docs/SYNTHETIC_DATA.md`, Data sets).

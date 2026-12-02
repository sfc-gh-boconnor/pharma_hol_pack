# Product costing data

The product costing app's synthetic SAP data: curated SAP BDC tables, the raw SAP extracts its dbt pipeline transforms, and a LEBA-shaped energy price feed. Built by `setup/tools/build_product_costing.py`, which runs the app's cost model (`apps/product-costing/generator/`) on the pharma master data's plants, products and active substances. Loaded by `apps/product-costing/sql/02_load_data.sql`.

| File | Table | Rows | What |
|---|---|---|---|
| `plant_master` | `SAP_BDC.PLANT_MASTER` (T001W) | 5 | The master's fictional plants |
| `material_master` | `SAP_BDC.MATERIAL_MASTER` (MARA) | 19 | 10 finished products (`PRODUCT_ID-FIN`), 4 active substances (`COMPOUND_ID-API`), 5 raw and packaging materials |
| `material_valuation` | `SAP_BDC.MATERIAL_VALUATION` (MBEW) | 95 | Current standard prices |
| `costing_header` | `SAP_BDC.COSTING_HEADER` (KEKO) | 2,850 | Cost estimates by material, plant and month |
| `cost_component_split` | `SAP_BDC.COST_COMPONENT_SPLIT` (KEPH) | 20,850 | 9 cost components, standard and actual |
| `material_ledger` | `SAP_BDC.MATERIAL_LEDGER` (CKMLCR) | 2,850 | Actual prices and quantities |
| `cost_budget` | `SAP_BDC.COST_BUDGET` | 1,710 | Budget: prior-year actuals |
| `mara_raw`, `t001w_raw`, `tcurr_raw`, `mbew_raw`, `material_ledger_doc`, `keph_raw` | `SAP_RAW.*` | 19 to 41,700 | Raw extracts in local currency, with SAP's quirks, for dbt |
| `bom_component` | `SAP_BDC.BOM_COMPONENT` | 70 | Bill of materials: 7 component lines per finished product that add back to the API, excipient and packaging cost (May 2026), with fictional supplier, sourcing and lead time. Built by `setup/tools/build_bom.py`, loaded by `sql/12_bom.sql` |
| `energy_price_indices` | `ENERGY_MARKET.ENERGY_PRICE_INDICES` | 150 | Monthly power prices for the 5 plant countries |

No personal data. Nothing here is a real company, plant or product.

## Method
- The cost model is deterministic: Python's `random` seeded with 42 (the seed the model's figures were tuned with), a separate seed 7 for the raw extracts, and a hash for energy jitter. Load times are a fixed timestamp. Re-running `generate` gives identical files.
- `validate` checks every table is written, the master's products and plants are the ones costed, the FY2026 story (April API price shock, May yield crisis at PL03 and PL05, June recovery), the deny-list, and file sizes.

## Rebuild
```bash
~/data_sources/venv/bin/python setup/tools/build_product_costing.py generate
~/data_sources/venv/bin/python setup/tools/build_product_costing.py validate
```
After a rebuild on an existing account, rebuild the dbt marts with `--full-refresh` (see `apps/product-costing/AGENT.md`).

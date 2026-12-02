# Data sources

All data in this pack is synthetic. How each data set is built, and the rules every builder follows, are in [SYNTHETIC_DATA.md](SYNTHETIC_DATA.md).

| Data set | Kind | Public sources it is calibrated to | Details |
|---|---|---|---|
| Pharma master data | Synthetic, fictional | none | [data/master/README.md](../data/master/README.md) |
| Clinical trial tables (DM, AE, LB, EX, BIOSAMPLE) | Synthetic, generated in SQL | none | `setup/01_seed_synthetic_data.sql` |
| Research registry and medical history | Synthetic people in real places | ONS Postcode Directory, Census 2021, English IMD 2025, Welsh WIMD, NHS QOF 2024/25, Overture Maps localities (each with its licence) | [data/registry/README.md](../data/registry/README.md) |
| Clinical trials app | Synthetic, built on the master | none | `data/clinical_crm/README.md` |
| Product costing app | Synthetic, built on the master | none | `data/product_costing/README.md` |

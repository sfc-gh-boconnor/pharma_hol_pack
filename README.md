# Industry HOL pack template

A framework for hands-on lab packs on Snowflake, extracted from the [banking HOL pack](https://github.com/sfc-gh-boconnor/banking_hol_pack). One engine, many industries.

```bash
python3 tools/new_pack.py --config pack.yaml --out ../my_pharma_hol_pack
```

See [docs/BUILD_A_PACK.md](docs/BUILD_A_PACK.md).

| Engine (reuse as is) | Industry layer (you author) |
|---|---|
| `lab-companion/` app, `guide/`, `INSTALL.sql`, `setup/00,03-05,11,13-17`, `teardown/`, `dataops-integration/`, `.cortex/skills/` | `setup/01_seed*.sql`, `data/`, `vignettes/`, `core/`, `docs/`, `checks.ts`, `setup/catchup/` |

All data in a pack must be synthetic or openly licensed.

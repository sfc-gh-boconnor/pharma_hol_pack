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

## This lab: research data sharing with Iceberg

Attendees need, on their own laptop:
- **Docker** (Docker Desktop or Colima), running
- **Cortex Code Desktop**
- the **Snowflake CLI**

Module P0 clones this repository in Cortex Code Desktop and runs the skill `/pharma-partner-setup`. The skill builds the partner engine and console images with the attendee's Docker and creates the partner side in their account (`share-demo/install_partner_side.sh`). If the account has no lab yet, it installs the whole lab first. GOV2, DE1 and DE2 need P0.

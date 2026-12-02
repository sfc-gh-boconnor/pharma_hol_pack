# Pharma research data sharing HOL

A hands-on lab on Snowflake: share governed clinical research data with outside partners. Snowflake-managed Iceberg
tables, privacy protection, least-privilege partner access through the Horizon Iceberg REST API, partner data requests
a steward approves, and the audit trail. All data is synthetic, for a fictional company, Novara Therapeutics.

Install it with `INSTALL.sql` (one account) or `setup/provision_account.sh`; the partner side is
`share-demo/install_partner_side.sh` (needs Docker for the partner's Spark engine).

The pack is built on the industry HOL pack framework, first extracted from the [banking HOL pack](https://github.com/sfc-gh-boconnor/banking_hol_pack): one engine, many industries. See [docs/BUILD_A_PACK.md](docs/BUILD_A_PACK.md) for how the engine and the industry layer fit together.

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

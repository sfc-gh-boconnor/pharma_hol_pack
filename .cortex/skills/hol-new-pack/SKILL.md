---
name: hol-new-pack
description: "Create a new industry HOL pack from the industry HOL pack template and tailor it to an industry or a named customer: pack.yaml, seed data, modules, use cases, regulations, data map, pathways, and the optional sharing kit and demo, modelled on reference/pharma (a whole pack) and reference/banking (examples). Also use to scaffold a vignette or register seed data in an existing pack. Triggers: new pack, new industry HOL, new hands-on lab, tailor the lab to a customer, add use cases, add regulations, scaffold a vignette, add a module."
---

# New industry HOL pack

Read `docs/BUILD_A_PACK.md` first. Every new pack is generated from the template repo
(`pharma_hol_pack_template`), never copied from another pack. Worked examples:
- `reference/pharma/`: a whole pack, each file at the path it takes in a pack.
- `reference/banking/`: single-file examples (executive demo, use cases, regulations, data map).

Read the matching example before writing each file. Copy its structure and level of detail, never its facts.

## 1. Brief

Ask (with ask_user_question) for:
- Industry, and the customer if the pack is for one (region, business lines)
- The customer's top 3 to 5 business priorities, in their words
- Regulators and regulations in scope (or "suggest them")
- Personas attending and session length
- Whether partners outside Snowflake read the data (the sharing kit), and whether to show the demo
- GitHub org and repo name

## 2. Generate

1. In the template repo, copy `pack.yaml` and fill it in. Leave `reference` empty unless the pack is a variant of pharma.
2. Run `python3 tools/new_pack.py --config <cfg> --out <dir>`. If it reports leftover placeholders, fix the config or the template and rerun into an empty folder.
3. `git init` in the new folder. Never commit or create a GitHub repo unless asked.

## 3. Tailor (one pass per file, each modelled on its example)

| Write | Example to model it on | Rules |
|---|---|---|
| `lab-companion/lib/pack.ts` | `reference/pharma/lab-companion/lib/pack.ts` | `BUSINESSES`: the customer's business lines plus `Every business`. `AREAS` ids match `setup/18_packs.sql` |
| `lab-companion/lib/welcome.ts` | `reference/pharma/lab-companion/lib/welcome.ts` | The hook in the customer's words |
| `lab-companion/lib/use-cases.json` | `reference/pharma/...` or `reference/banking/lab-companion/lib/use-cases.json` | One per priority from the brief. `steps[].code` must be real module codes; `addedOn` is today; `whyNow` only with an https source you have read; `demo` only if the demo is on |
| `lab-companion/lib/regulations.ts` | `reference/banking/lab-companion/lib/regulations.ts` | Each `duty` paraphrases only the linked primary source, read on `verifiedOn` (use web_fetch). If you can't verify a source, leave the regulation out and say so. `ENFORCEMENT` cases need a real public notice URL |
| `lab-companion/lib/data-map.ts` | `reference/pharma/lab-companion/lib/data-map.ts` | Must match the tables in `setup/01*.sql` and `docs/data_model.md`; `modules` must exist |
| `core/pathways.json`, `core/tracks.json`, `core/architecture.json`, `core/C0_README.md`, `core/C1_README.md`, `core/C2_data_product_tour.md` | `reference/pharma/core/` | Personas from the brief; outcome-led blurbs |
| `setup/18_packs.sql`, `dataops-integration/event_instructions.md`, `README.md` | `reference/pharma/` | Pack name and story |
| Seed data and vignettes | step 4 | Synthetic data only. For a named customer, use their terminology and business lines, never their real data or customer names |

For a named customer: their name goes only in a git-ignored `setup/tools/<slug>_private.py`. Packs, README
and prompts use a fictional company, so a public repo never names the customer.

## 4. Build modules

1. Write seed data in `setup/01_seed_synthetic_data.sql`. Register any extra scripts or data copies between `BEGIN INDUSTRY STEPS` and `END INDUSTRY STEPS` in `setup/11_lab_data_loader.sql`. Put account-level grants in `setup/<nn>_<name>_admin.sql`.
2. For each module: `python3 tools/new_vignette.py <CODE> <slug> "<title>" "<persona>" <mins>`. Then add its checks in `lab-companion/lib/checks.ts`, its prefix in `core/tracks.json`, a pathway entry in `core/pathways.json`, and a catch-up (skill `hol-catchup`) if later modules depend on it.
3. Replace the starter module DA1, its check `da1_region_growth` and the starter table once the real modules exist.

## 5. Sharing kit and demo (optional)

Only if the brief needs them. Set `sharing: true` / `demo: true` in `pack.yaml` (or `SHARING_ENABLED` / `DEMO_ENABLED` in `lib/pack.ts`). The kit is written against the pharma tables: model the pack's own sharing setup on `reference/pharma/setup/03*_*.sql`, then update the table lists in `share-demo/` and the demo stops (`lib/demo.ts`, `components/demo/`). For a banking-style executive demo, follow `reference/banking/` (`12*_demo*.sql`, `lab-companion/app`).

## 6. Validate

Run `node lab-companion/scripts/sync-content.mjs`, `(cd lab-companion && npx tsc --noEmit)` and `python3 guide/build_guide.py`.
Follow `AGENTS.md`: outcome-led titles, one action per line, deterministic prompts, real check ids only.
Report which regulations and sources were verified, and any that were left out.

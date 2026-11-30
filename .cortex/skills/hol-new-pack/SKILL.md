---
name: hol-new-pack
description: "Create a new industry HOL pack from this template and tailor it to an industry or a named customer: use cases, regulations, data map, pathways and an optional executive demo, modelled on the banking examples in reference/banking/. Also use to scaffold a vignette or register seed data in an existing pack. Triggers: new pack, new industry HOL, tailor the lab to a customer, add use cases, add regulations, scaffold a vignette, add a module."
---

# New industry HOL pack

Read `docs/BUILD_A_PACK.md` first. The banking pack is the worked example for every industry-layer file:
`reference/banking/` holds the originals (use cases, regulations, data map, executive demo app code and `12*_demo` SQL).
Read the matching example before writing each file and copy its structure and level of detail, never its banking facts.

## 1. Brief

Ask (with ask_user_question) for:
- Industry, and the customer if the pack is for one (name, region, business lines)
- The customer's top 3 to 5 business priorities, in their words
- Regulators and regulations in scope (or "suggest them")
- Personas attending and session length
- GitHub org and repo name

## 2. Generate

Copy `pack.yaml`, fill it in, run `python3 tools/new_pack.py --config <cfg> --out <dir>`, then `git init` there. Never commit unless asked.

## 3. Tailor (one pass per file, each modelled on its example)

| Write | Example to model it on | Rules |
|---|---|---|
| `lib/pack.ts` `BUSINESSES` | banking: `Retail`, `Corporate` | The customer's business lines, plus `Every business` |
| `lab-companion/lib/use-cases.json` | `reference/banking/lab-companion/lib/use-cases.json` | One per priority from the brief. `steps[].code` must be real module codes; `addedOn` is today; `whyNow` only with an https source you have read; omit `demo` unless the demo is enabled |
| `lab-companion/lib/regulations.ts` | `reference/banking/lab-companion/lib/regulations.ts` | Each `duty` paraphrases only the linked primary source, read on `verifiedOn`. Use web_fetch to read it. If you can't verify a source, leave the regulation out and say so. `ENFORCEMENT` cases need a real public notice URL |
| `lab-companion/lib/data-map.ts` | `reference/banking/lab-companion/lib/data-map.ts` | Must match the tables in `setup/01_seed*.sql` and `docs/data_model.md`; `modules` must exist |
| `core/pathways.json`, `core/architecture.json`, `core/C0_README.md` | the banking versions in the banking_hol_pack repo | Personas from the brief; outcome-led blurbs |
| Seed data and vignettes | step 4 | Synthetic data only. For a named customer use their terminology and business lines, never their real data or customer names |

For a named customer: put their name only in `README.md`, the welcome text (`components/lab/welcome.tsx`) and pathway blurbs, so the pack can be re-tailored by replacing those.

## 4. Build modules

1. Author seed data (`setup/01_seed_synthetic_data.sql`) and register any extra scripts in `setup/11_lab_data_loader.sql`.
2. For each module: `python3 tools/new_vignette.py <CODE> <slug> "<title>" "<persona>" <mins>`, then add checks in `lab-companion/lib/checks.ts`, a pathway entry in `core/pathways.json`, and a catch-up (skill `hol-catchup`) if later modules depend on it.
3. Delete the `EX1` example module and its check when the first real module exists.

## 5. Executive demo (optional)

Only if asked. Model it on `reference/banking/lab-companion/app` (`demo`, `api-demo`), `lib/demo.ts`, `lib/demo-stops.ts` and `reference/banking/12*_demo*.sql`: a separate `<PACK>_DEMO` database, stops as data, each stop linked to the module that builds it. Then set `DEMO_ENABLED = true` in `lib/pack.ts` and add `demo` links to the use cases.

## 6. Validate

`cd lab-companion && node scripts/sync-content.mjs && npx tsc --noEmit`, then `python3 guide/build_guide.py`.
Follow `AGENTS.md`: outcome-led titles, one action per line, deterministic prompts, real check ids only.
Report which regulations and sources were verified and any that were left out.

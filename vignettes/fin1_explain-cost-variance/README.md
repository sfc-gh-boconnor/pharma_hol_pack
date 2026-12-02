# FIN1: Explain a product cost variance with AI

| | |
|---|---|
| **Persona** | Finance Analyst |
| **Time** | ~25 min |
| **Prerequisites** | The product costing app, built with the `pharma-lab-build` skill |

## Business question
> Our finished products cost almost 10% more than standard in May. Which plants and products drove it, which cost component started it, and which of our studies depend on those compounds?

## What you'll build
- An answer from the product costing semantic view, `PHARMA_COSTING.ANALYTICS.PRODUCT_COSTING_SV`, in plain English.
- `PHARMA_HOL.ANALYTICS.COMPOUND_COST_VARIANCE`: May's cost variance for each compound, joined to its studies through the pharma master data.

## Steps
### Find where the variance came from
Where: the **CoCo** tab, in a **New session**
The product costing app models SAP product costing for the same company as the rest of the lab. Its semantic view gives Cortex the costing metrics and the words finance uses.
```prompt
Using the semantic view PHARMA_COSTING.ANALYTICS.PRODUCT_COSTING_SV, show the average cost variance percent of finished products (material type FERT) by period for fiscal year 2026, then by plant for period 005 (May), highest first. Do not ask source-selection questions.
```
Expect: about 1% in January to March, 5.8% in April and 9.6% in May. In May, Eastfield API and Formulation (14.7%) and Riverside Biologics (14.1%) are highest.
Check: fin1_semantic_view

### Find the component that started it
Where: the **CoCo** tab, same session
A variance has a cause. The cost component split shows which part of the cost moved first.
```prompt
From PHARMA_COSTING.ANALYTICS.COST_COMPONENT_DETAIL, compare the total component variance (ACTUAL_COST minus STANDARD_COST) by COST_COMPONENT for fiscal year 2026 periods 003 and 004, ordered by the period 004 variance, highest first. Do not ask source-selection questions.
```
Expect: API / Drug Substance jumps the most from March to April: the API price shock.

### Join cost to the clinical portfolio
Where: the **CoCo** tab, same session
Every product is made from a compound in the pharma master data, and every study tests one. So finance and R&D share one view of the business.
```prompt
Create the view PHARMA_HOL.ANALYTICS.COMPOUND_COST_VARIANCE: for each compound in PHARMA_HOL.MASTER.COMPOUND that has a product in PHARMA_HOL.MASTER.PRODUCT, its COMPOUND_ID, GENERIC_NAME, the average COST_VARIANCE_PCT in May 2026 (FISCAL_YEAR 2026, PERIOD '005') from PHARMA_COSTING.ANALYTICS.PRODUCT_COST_SUMMARY, joining MATERIAL_NUMBER to PRODUCT_ID || '-FIN', rounded to 1 decimal, and a comma-separated list of the active (not Completed) studies in PHARMA_HOL.MASTER.STUDY whose INVESTIGATIONAL_PRODUCT is the compound. Then show it ordered by the variance, highest first. Do not ask source-selection questions.
```
Expect: eight compounds. Oculiprant, relvamab and artrelimab, the biologics, are highest at about 18%. Glifenor (NVX-202) is lowest at 4.4%, with active studies NOVA-202 and NOVA-515. Novacitinib has none: NOVA-101 is completed.
Check: fin1_compound_view

### See it in the app
Where: the **product costing app** (its link is on the home page)
1. Open **Live Demo**, then **Variance Analysis**.
2. Pick **Riverside Biologics** and period **005**.
3. Open **Ask Cortex AI** and ask `Why did Riverside's costs rise in May?`
The app reads the dbt marts built from the raw SAP extracts, so its numbers match the semantic view.

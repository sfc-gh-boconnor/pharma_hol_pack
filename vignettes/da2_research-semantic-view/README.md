# DA2: Ask research questions in your own words

| | |
|---|---|
| **Persona** | Research Data Steward |
| **Time** | ~25 min |
| **Prerequisites** | Nothing to build first. For the last step, GOV3 for the Requests page |

## Business question
> Partners and study teams ask about "heart problems" or "how many could we recruit", not MHDECOD or RECRUITMENT_POOL. I need one place that says what our words mean, and tools that use it, so everyone gets the same answer.

## What you'll build
- `PHARMA_HOL.ANALYTICS.RESEARCH_SV`: a semantic view over trials, medical history and the recruitment pool, with its metrics, synonyms and body-system grouping taken from the research ontology.
- A new synonym in the research ontology, which both the semantic view and the partner request service then understand.

## Steps
### Read what the ontology says
Where: the **CoCo** tab, in a **New session**
The research ontology (`PHARMA_HOL.ONTOLOGY`) lists each business concept with its definition and synonyms, how concepts relate, and which table or column implements each one. It is kept in `ontology/research_ontology.yaml` and shaped for Snowflake Business Ontology, which is in private preview.
```prompt
From PHARMA_HOL.ONTOLOGY, show the definition and synonyms of the concept 'Heart and circulation' (CONCEPT joined to SYNONYM on DOMAIN and NAME), then list each BODY_SYSTEM in PHARMA_HOL.ONTOLOGY.BODY_SYSTEM with its conditions. Do not ask source-selection questions.
```
Expect: "heart problems" and "cardiac" among the synonyms, and five body systems; Heart and circulation has four conditions.

### Build a semantic view from it
Where: the **CoCo** tab, same session
A semantic view gives Cortex Analyst, and anyone writing SQL, the same metrics and the same words. Here the body systems and synonyms come straight from the ontology.
1. Paste the prompt below.
2. If CoCo can't build it, press **Fast-forward** on this page, wait for the ticks, then go on.
```prompt
Create the semantic view PHARMA_HOL.ANALYTICS.RESEARCH_SV. Tables: study (PHARMA_HOL.RAW_DATA.STUDY, key STUDY_ID), subjects (PHARMA_HOL.RAW_DATA.DM, key USUBJID), adverse_events (PHARMA_HOL.RAW_DATA.AE, key AESEQ_ID), labs (PHARMA_HOL.RAW_DATA.LB), medical_history (PHARMA_HOL.RAW_DATA.MH, key USUBJID and MHSEQ) and pool (PHARMA_HOL.REGISTRY.RECRUITMENT_POOL, key POOL_ID). Join subjects and pool to study on STUDY_ID, and adverse_events, labs and medical_history to subjects on USUBJID. Dimensions: study.study_id, subjects.arm, subjects.sex, adverse_events.severity, labs.visit, medical_history.condition (MHDECOD), medical_history.category (MHCAT), pool.ethnic_group, and medical_history.body_system as a CASE built from the rows of PHARMA_HOL.ONTOLOGY.BODY_SYSTEM, else 'Other'. Metrics: subjects.subjects (distinct USUBJID), adverse_events.subjects_with_ae, labs.mean_alt (ALT only, rounded to 1 decimal), medical_history.subjects_with_comorbidity (distinct USUBJID where MHCAT = 'COMORBIDITY'), pool.eligible_people (count of POOL_ID) and pool.recruitment_rate (percentage RECRUITED, 1 decimal). Give each metric and dimension the definition and synonyms of its concept in PHARMA_HOL.ONTOLOGY. Do not ask source-selection questions.
```
Expect: the semantic view is created with at least six metrics.
Check: da2_semantic_view

### Ask it a question in your own words
Where: the **CoCo** tab, same session
Nobody wrote "heart problems" into the data. The semantic view knows it from the ontology.
```prompt
Using the semantic view PHARMA_HOL.ANALYTICS.RESEARCH_SV, how many subjects have heart problems in each study? Do not ask source-selection questions.
```
Expect: NOVA-101 41, NOVA-202 147 and NOVA-303 96. NOVA-202 tests a diabetes and kidney drug, so its subjects are older and have more heart conditions.
Check: da2_analyst_answer

### Teach it a new word
Where: the **CoCo** tab, same session
When people use a word the ontology doesn't know, a steward adds it once and every tool that reads the ontology picks it up.
```prompt
Insert a row into PHARMA_HOL.ONTOLOGY.SYNONYM with DOMAIN 'Clinical', NAME 'Heart and circulation' and SYNONYM 'heart trouble' (leave ADDED_BY to its default), then show the row for 'heart trouble' in PHARMA_HOL.ONTOLOGY.TERM_LOOKUP. Do not ask source-selection questions.
```
Expect: TERM_LOOKUP maps "heart trouble" to Heart and circulation.
Check: da2_synonym_added

### See the request service understand it
Where: the **Requests** page, **Log a phone request**
The partner request service reads the same ontology before the AI sees a question.
1. Choose **Partner B (research collaborator)**.
2. Type `How many of your trial patients have heart trouble, by study?`
3. Press **Log request**, then open it and read the first box in the flow, **Understood terms**.
4. Type the reason `DA2 practice` and press **Reject**, so it doesn't count towards later answers.

Expect: Understood terms says "heart trouble" means the body system Heart and circulation, and the answer is grouped by body system.

## Check your work
One file says what your words mean. The semantic view, Cortex Analyst and the partner request service all read it, so "heart problems" gives 41, 147 and 96 subjects wherever it is asked.

## In your organisation
Start the ontology from the words in real requests, and give a steward the job of adding synonyms. When Snowflake Business Ontology is available on your account, import `ontology/research_ontology.yaml`: the concepts, relationships and representations carry over, and its drafts go to a steward for approval.

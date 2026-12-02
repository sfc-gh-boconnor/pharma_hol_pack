# GOV5: Answer sensitive questions safely

| | |
|---|---|
| **Persona** | Research Data Steward |
| **Time** | ~30 min |
| **Prerequisites** | GOV3 for the Requests page; nothing to build first |

## Business question
> Partners now ask about the registry and about health: how many people we could recruit, whether we recruit fairly by ethnicity and deprivation, and which conditions our subjects have. I need to answer without letting anyone single out a person, even by combining answers.

## What you'll build
- An approved recruitment-equity answer for partner B, by deprivation and ethnic group, with a recorded reason because ethnicity is special category data.
- A rejected request that would have combined with that answer to expose small groups.

## Steps
### Read the rules for sensitive questions
Where: the **Requests** page, **Rules** tab
Registry answers follow stricter rules than trial answers.
1. Open **Requests** in the top bar, then the **Rules** tab.
2. Pick **Partner B** and read the flow: checks 7, 9 and 10 are new.
Expect: partner A can ask about eligible people by region and deprivation; partner B also about recruitment, ethnic group and health conditions. Registry answers need at least 10 people in a group, and an answer can use at most 3 breakdowns that describe people.

### Cut a feasibility question down to size
Where: the **Requests** page, **Log a phone request**
1. Choose **Partner A**.
2. Type the question: *How many eligible people are in the registry near our sites, by region, sex, age band and deprivation?*
3. Press **Log request** and open it.
Expect: the measure is eligible people. Check 7, **Too much about people?**, shows **Changed**: four breakdowns describe people, so region is removed and sex, age band and deprivation remain.
- **Why a cap:** each breakdown on its own is harmless. Together, region, sex, age band and deprivation narrow a group to a handful of people.

### Answer a question about ethnicity
Where: the **Requests** page, **Log a phone request**
1. Choose **Partner B**.
2. Type: *What share of eligible registry people were recruited into trials, by ethnic group and deprivation quintile?*
3. Press **Log request** and open it.
Expect: check 8, **Small numbers**, merges ethnic group into White and ethnic minority groups, and check 9, **Special category data?**, shows **Changed**. In the preview, the most deprived quintile (Q1) recruits fewer people than the less deprived ones.

### Approve it with a reason
Where: the same request
1. Press **Approve** with the reason box empty.
2. Type a reason, for example *Recruitment equity monitoring agreed with partner B; aggregate rates, groups of 10 or more*, then press **Approve** again.
Expect: the first press is refused because the answer includes special category data; the second builds the answer table.
Check: gov5_equity_approved
- **Why a reason:** Article 9 of UK GDPR lets research use ethnicity with safeguards. A recorded, named decision is one of them, and auditors ask for it.

### Spot a differencing attack
Where: the **Requests** page, **Log a phone request**
A partner can try to rebuild a hidden number from two safe answers. A rate and the count it is a rate of give the count recruited.
1. Choose **Partner B**.
2. Type: *How many eligible registry people are there by ethnic group and deprivation quintile?*
3. Press **Log request** and open it.
4. Read check 10, **Combines with an earlier answer?**, then press **Reject** with a reason.
Expect: check 10 shows **Changed**: with the answer you just approved, 3 groups come to fewer than 10 people. The request is rejected.
Check: gov5_differencing_caught
**Tip:** if the AI reads a question differently, use **Revise and re-check** to choose the measure and breakdowns yourself.

### Answer a question about health conditions
Where: the **Requests** page, **Log a phone request**
Comorbidities matter for safety analysis, but rare conditions in a small trial can point at one person.
1. Choose **Partner B**.
2. Type: *How many subjects in each study have each other long-term condition, such as heart disease or depression?*
3. Press **Log request** and open it.
Expect: the measure is subjects with a comorbidity. Check 8 merges the conditions into body systems (heart and circulation, diabetes and kidney, lungs, mental health and skin, as the research ontology groups them), and check 9 shows **Changed** because health conditions are special category data.
- **Why body systems:** a single condition such as heart failure covers only a few subjects in one study. Grouping keeps the clinical meaning and every group above the minimum.

## Check your work
You approved a sensitive answer with a recorded reason, and you caught and rejected a request that would have combined with it to expose small groups.

## In your organisation
Disclosure control in research is more than a minimum count per cell: it also covers combinations of breakdowns, special category data and answers that can be subtracted from each other. Writing those rules down as data, checking every request against them in the same order, and keeping a named decision for each sensitive release is what trusted research environments and data access committees do. Here the same steps run on every request before any table leaves your account.

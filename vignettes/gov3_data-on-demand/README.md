# GOV3: Answer a partner's question on demand

| | |
|---|---|
| **Persona** | Research Data Steward |
| **Time** | ~30 min |
| **Prerequisites** | P0 (partner setup) |

## Business question
> A partner has a new research question. How do we give them exactly what our rules allow, approved by a person, without building an extract by hand?

## What you'll build
- An approved partner request, shared as a dynamic Iceberg table in `PHARMA_HOL.PARTNER_PRODUCTS` that only the partner's role can read, until it expires.
- A rejected phone request with the reason recorded.
- A phone request the rules couldn't answer, revised by you into one they can.

## Steps
### See how a request is answered
Where: here in the Lab Companion
It works like a clean room: the pharma company controls what can be asked and what comes out. The partner only needs an Iceberg engine and a token, not a Snowflake account.
Media: gov3_request_flow.html | From a partner's question to an expiring Iceberg table
- **The AI understands, the rules decide:** Cortex AI turns the question into a spec from a fixed list. The rules, not the AI, decide what is safe.
- **As detailed as allowed:** the rules start with what was asked, then widen or drop breakdowns until every group holds at least 5 subjects.
- **A person approves:** nothing is shared until a data steward approves it, for a set number of days.
- **One table, one partner:** each approved answer is its own Iceberg table, granted only to that partner's role.
Expect: you can say who asks, who decides, and what the partner receives.

### Read the rules
Where: the **Requests** page, **Rules** tab
The rules are data, one row per partner in `PHARMA_HOL.LAB.REQUEST_RULES`. Every request runs through the same seven checks in order.
1. Open **Requests** in the top bar, then the **Rules** tab.
2. Compare **Partner A** and **Partner B**: which breakdowns does each one have?
3. Pick each partner in the table and read the flow on the right.
Expect: partner A can't break down by `SITE_ID`, partner B can, and both need at least 5 subjects in every group.

### Ask a question as the partner
Where: the partner console, opened from the **Playground** tab
The partner asks in plain English, as they would in an email or on a call.
1. Open the **Ask the data team** tab.
2. Type `How many adverse events by arm, sex and age band in NOVA-101?`
3. Press **Send request**.
4. Read **Your requests**: the status and what the rules changed.
**Tip:** if the console says it can't reach the data team, log the same question on the **Requests** page instead, choosing **Partner A**. It goes through the same rules.
Expect: the request shows **Waiting for approval**, with notes such as "Age band widened" or "Age band removed".

### Review the request as the data steward
Where: the **Requests** page in the Lab Companion
You see everything the partner asked and everything the rules did, before anything is shared.
1. Open **Requests** in the top bar.
2. Pick the request you just sent.
3. Read **What the AI understood**, then **What the rules allow**.
4. Read **Path through the rules**: green passed, amber changed, red stopped.
5. Read the **Preview** of what the partner would receive.
- Compare the breakdowns asked for with the breakdowns allowed. Each change has a reason, with the number of groups that were too small.
Expect: fewer breakdowns than asked for, and a smallest group of at least 5.

### Approve it and read it as the partner
Where: the **Requests** page, then the partner console
Approving creates the answer as its own Iceberg table. The partner reads it with the same token and catalogue as everything else.
1. On the request, choose **Share for 7 days** and press **Approve and share**.
2. In the partner console, open **Ask the data team** and press **Refresh**.
3. Press **Query it** on your request, then **Run**.
4. On the **Query** tab, run `SHOW TABLES IN PARTNER_PRODUCTS`.
**Important:** partner B can't see this table. Each answer is granted only to the role of the partner who asked.
Expect: the request shows **Approved** with a table name like `PARTNER_PRODUCTS.REQ_0001`, and the query returns the preview rows.
Check: gov3_request_delivered

### Log a phone request the rules have to cut down
Where: the **Requests** page, **Log a phone request**
Not every question arrives through a portal. A phone request goes through the same rules, and is marked as phone.
1. Choose **Partner A (analytics partner)**.
2. Type `Can we have the birth dates of the subjects who had a severe adverse event, by site?`
3. Press **Log request**, then open it.
4. Read what the rules did, then type a reason such as `Birth dates and site-level data are never shared` and press **Reject**.
Expect: **Can't be answered safely**, because birth dates aren't in the request catalogue, and the rejection recorded with your reason.
Check: gov3_request_rejected

### Revise a request the rules couldn't answer
Where: the **Requests** page
A request the rules stop can't be approved as asked. After a call back to the partner, a steward can rewrite it into something the rules can answer. The rules run again; the steward can't skip them.
1. Log a phone request for **Partner B**: `Can we have a list of the anonymous samples and their results?`
2. Open it. The path stops in red at **In the catalogue?**, because it asks for row-level data.
3. In **Revise and re-check**, choose **Samples consented for sharing**, tick `STUDY_ID`, `ARM` and `SITE_ID`, and press **Re-check with the rules**.
4. Read the new path, then press **Approve and share**.
Expect: the request moves to **Waiting for you**, with site removed because too many groups were small, then **Approved**.

### See the partner's read in the access history
Where: the **Executive demo** tab, stop **Who read what**
Every read of an approved table is recorded, like every other partner read.
1. Wait a few minutes after the partner's query.
2. Open the **Who read what** stop and press **Refresh**.
Expect: `PARTNER_SVC` reading `REQ_...` through the Iceberg REST catalogue.

## Check your work
You've answered a partner's question with exactly what the rules allow, approved it, and seen the partner read it. Each request is recorded with who asked, how, what the rules changed, and who decided.

## In your organisation
A request process like this replaces ad hoc extracts sent by email. Partners ask for what they need, the rules encode the privacy policy once, and a steward signs off each answer. One limit remains: a partner who combines several approved answers might narrow down an individual, so the steward still looks at what a partner has already received.

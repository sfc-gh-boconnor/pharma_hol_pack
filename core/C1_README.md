# C1: Explore the Iceberg data product

| | |
|---|---|
| **Persona** | All personas |
| **Time** | ~20 min |
| **Prerequisites** | C0 |

## Business question
> What has the platform team published to us, and what can we (not) do with it?

## What you'll build
- Nothing yet: you look under the hood of one governed data product with Cortex Code, the way a partner's engine will.

## Steps
### Find the files an outside engine opens
Where: the **CoCo** tab, in your C0 session or a **New session**
An outside engine never sees a Snowflake table. It asks the catalogue for the table's metadata file, then reads the data files that file lists.
```prompt
Show the Iceberg metadata location for the table PHARMA_HOL.RAW_DATA.DM using SYSTEM$GET_ICEBERG_TABLE_INFORMATION, and explain in three short bullets what Snowflake-managed Iceberg means for other engines reading this data. Do not ask which database to use.
```
Expect: a `metadataLocation` path ending in `.metadata.json`, and three bullets.

### See which rules protect the data
Where: the **CoCo** tab, same session
The data is governed: rules are attached to the tables themselves, so they travel with the data to every engine.
```prompt
For the tables PHARMA_HOL.RAW_DATA.DM and PHARMA_HOL.RAW_DATA.BIOSAMPLE, list every masking or row access policy attached, with the column or columns it applies to, using INFORMATION_SCHEMA.POLICY_REFERENCES. Explain in one line each what that kind of policy does. Do not ask which database to use.
```
Expect: a masking policy on `DM.BIRTH_DATE` and a row access policy on `BIOSAMPLE` (on `CONSENT_EXTERNAL_SHARING`).
**Tip:** you can see that the policies are attached, but not their rules. Only the data stewards' role can read and change them, which is the point.

### Compare what you see with what a partner will get
Where: the **CoCo** tab, same session
The same rules give a different answer depending on who asks. You see everything; a partner role sees less.
```prompt
In PHARMA_HOL.RAW_DATA, show the first three subjects in DM with USUBJID and BIRTH_DATE, then count all rows in BIOSAMPLE and the rows where CONSENT_EXTERNAL_SHARING is true. Explain that the masking policy will return an empty birth date to a partner role and that the row access policy will show a partner only the consented biosamples. Do not ask which database to use.
```
Expect: real birth dates for you, 1,800 biosamples in total, and 1,257 consented, which is all a partner will see.

## Check your work
You know where an Iceberg table's files are, which rules protect the research tables, and how the same table looks to you and to a partner.

## In your organisation
Because the rules are attached to the data rather than written into each report or extract, the data stewards change one policy and every engine, internal or external, follows it at once.

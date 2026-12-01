# DE2: Connect your own Spark cluster

| | |
|---|---|
| **Persona** | Partner Data Scientist |
| **Time** | ~30 min |
| **Prerequisites** | C0 and P0 (partner setup), and your own Spark 3.5 with Python. No cluster? Spark on your laptop counts (see the first step). |

## Business question
> A partner has their own Spark cluster. What exactly do they need to read our governed tables, and what will they see?

## What you'll build
- `PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET`: the settings a partner copies into their own Spark session.

## Steps
### Have your own Spark ready
Where: your own Spark cluster, or a terminal on your laptop
This module plays the partner's platform team, so it needs a Spark that isn't the lab's.
- **A Spark 3.5 cluster you already use**, with Python (PySpark) and access to the internet to download the Iceberg packages. Any notebook on it will do.
- **No cluster:** run Spark on your laptop instead.
1. Check Java is installed: `java -version` should print 11 or 17.
2. Install Spark for Python: `pip install pyspark==3.5.3`.
3. Start Python and run `import pyspark; print(pyspark.__version__)`.
**Important:** you also need a partner token. Ask your facilitator for an access pack, which they make with `share-demo/onboard_partner.sh`. If you don't have one, read the Spark steps and do the comparison in the partner console, which holds the partner's token for you.
Expect: `3.5.3` (or your cluster's 3.5 version) and a token from your facilitator, or a plan to use the console.

### Write the connection sheet for the partner
Where: the **CoCo** tab, in a **New session**
A partner needs a handful of settings. Writing them down once gives every partner the same instructions.
```prompt
Create the table PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET with columns SETTING and VALUE and one row for each of these settings. catalog_uri: https://<account hostname>/polaris/api/catalog, where the hostname is this account's public Snowflake hostname in lower case with underscores replaced by hyphens. warehouse: PHARMA_HOL. namespace: RAW_DATA. role_scope: session:role:PARTNER_READER. token_endpoint: the catalog_uri followed by /v1/oauth/tokens. iceberg_runtime: org.apache.iceberg:iceberg-spark-runtime-3.5_2.12:1.11.0. aws_bundle: org.apache.iceberg:iceberg-aws-bundle:1.11.0. credential_delegation: vended-credentials. Do not ask source-selection questions.
```
Expect: a table with eight rows, one per setting.
Check: de2_connection_sheet

### Check the partner role is ready
Where: the **CoCo** tab, same session as the sheet
Before a partner connects, confirm the role they use can read the tables and that the policies are attached. Finding a missing grant now saves the partner a failed first run.
```prompt
Using SHOW GRANTS TO ROLE PARTNER_READER, list the privileges that role holds in PHARMA_HOL on the RAW_DATA and GOVERNANCE schemas and their tables. Then, using INFORMATION_SCHEMA.POLICY_REFERENCES, list every masking or row access policy attached to PHARMA_HOL.RAW_DATA.DM and PHARMA_HOL.RAW_DATA.BIOSAMPLE. Do not ask source-selection questions.
```
Expect: SELECT on the research tables, a masking policy on `DM.BIRTH_DATE` and a row access policy on `BIOSAMPLE`.
Check: de2_partner_ready

### Start Spark with the Iceberg packages
Where: the partner's own Spark cluster, in a notebook or a terminal
The partner uses their own cluster, not a Snowflake one. They need Spark 3.5 and the two Iceberg packages from the sheet.
1. Start the session with the settings below, replacing the placeholders with the values from your sheet.
2. Keep the token in the cluster's secret store, not in the notebook.
```python
from pyspark.sql import SparkSession as Sp

spark = (
    Sp.builder.appName("PartnerResearch")
    .config("spark.jars.packages",
            "org.apache.iceberg:iceberg-spark-runtime-3.5_2.12:1.11.0,org.apache.iceberg:iceberg-aws-bundle:1.11.0")
    .config("spark.sql.extensions", "org.apache.iceberg.spark.extensions.IcebergSparkSessionExtensions")
    .config("spark.sql.defaultCatalog", "research")
    .config("spark.sql.catalog.research", "org.apache.iceberg.spark.SparkCatalog")
    .config("spark.sql.catalog.research.type", "rest")
    .config("spark.sql.catalog.research.uri", "<catalog_uri>")
    .config("spark.sql.catalog.research.warehouse", "PHARMA_HOL")
    .config("spark.sql.catalog.research.credential", PARTNER_TOKEN)
    .config("spark.sql.catalog.research.scope", "session:role:PARTNER_READER")
    .config("spark.sql.catalog.research.header.X-Iceberg-Access-Delegation", "vended-credentials")
    .getOrCreate()
)
```
**Tip:** `PARTNER_TOKEN` is the partner's programmatic access token. Spark exchanges it for a short-lived access token at the token endpoint, so the partner never handles the second token.
Expect: a Spark session with a catalogue named `research`.

### Read the shared tables and see the policies work
Where: the partner's own Spark cluster, same session
The same query returns different values for the partner than for you, because the policies follow the role.
1. List the tables with `spark.sql("SHOW TABLES IN RAW_DATA").show()`.
2. Run `spark.sql("SELECT USUBJID, SEX, BIRTH_DATE FROM RAW_DATA.DM LIMIT 5").show()`.
3. Run `spark.sql("SELECT COUNT(*) FROM RAW_DATA.BIOSAMPLE").show()`.
Expect: seven tables, an empty `BIRTH_DATE`, and fewer biosamples than the 1,800 you see as a lab user.
**Important:** this lab tested Iceberg 1.11. Engines that can't ask the catalogue to apply the policies, such as PyIceberg, are refused on protected tables.

### Compare with the partner console's Spark engine
Where: the partner console, opened from the **Playground** tab
The console runs the same kind of Spark session as the partner's cluster, so you can see what a healthy one looks like.
1. Open the **Spark admin** tab.
2. If **Session** says `not started`, press **Start session** and wait about a minute.
3. Read the cards: Spark version, mode, Iceberg runtime and **Partner connection**.
4. Go to the **Query** tab and run **Sites ranked by adverse events (window function)**, **Dose by arm** and **Explain a query**.
5. Open **The same query as a Spark DataFrame** under an example to see the code your own cluster would run.
6. Go back to **Spark admin** and read **Recent queries**.
**Important:** this Spark runs on a single node, not as a cluster with workers. **Stop session** ends it for everyone using the console.
Expect: the session shows `running`, the three queries appear in **Recent queries**, and the settings match your connection sheet.

## Check your work
You have a connection sheet any partner can use and you know what their Spark session will and will not see.

## In your organisation
A partner's platform team can read the shared tables from the cluster they already run. The data owner decides the token's lifetime and role, and can revoke access without touching the partner's code. If the partner's cluster sits behind a firewall, the data owner may also restrict which addresses can use the token through a network policy.

# C2: Data product tour (20 min, all personas, facilitator-led)

A guided look at the end state everyone will be building towards, so each pathway knows where its work fits.

<!-- architecture:start (generated from core/architecture.json by guide/build_guide.py: edit that, not this) -->
```mermaid
flowchart LR
  subgraph L1["1. Research sources"]
    direction TB
    L1_1["<b>Studies and sites</b><br/>C0"]
    L1_2["<b>Participants</b><br/>C0"]
    L1_3["<b>Labs and safety</b><br/>C0"]
    L1_4["<b>Biosamples</b><br/>C0"]
    L1_5["<b>Research registry</b><br/>REG1"]
    L1_6["<b>Partner research shares</b><br/>C0"]
    L1_7["<b>Medical history</b><br/>GOV4, GOV5"]
  end
  subgraph L2["2. Open storage"]
    direction TB
    L2_1["<b>Iceberg in RAW_DATA</b><br/>C0, C1"]
  end
  subgraph L3["3. Protect"]
    direction TB
    L3_1["<b>Masking</b><br/>GOV1"]
    L3_2["<b>Consent filter</b><br/>GOV1"]
    L3_3["<b>De-identified view</b><br/>GOV1"]
    L3_4["<b>Personal data tags</b><br/>GOV4"]
  end
  subgraph L4["4. Share"]
    direction TB
    L4_1["<b>Partner summary</b><br/>GOV2"]
    L4_2["<b>Iceberg REST endpoint</b><br/>GOV2, DE1"]
    L4_3["<b>Partner identity</b><br/>GOV2"]
    L4_4["<b>Data on demand</b><br/>GOV3"]
    L4_5["<b>Sensitive questions</b><br/>GOV5"]
  end
  subgraph L5["5. Consume"]
    direction TB
    L5_1["<b>Spark</b><br/>DE1"]
    L5_2["<b>Research answers</b><br/>DA1"]
    L5_3["<b>Research ontology and semantic view</b><br/>DA2"]
    L5_4["<b>Lab content, search and assistant</b><br/>APP2"]
  end
  L1 --> L2 --> L3 --> L4 --> L5
  GOV["<b>Govern, across every step</b><br/>GOV1, GOV2, GOV3, GOV4, GOV5"]
  GOV -.- L1
  GOV -.- L2
  GOV -.- L3
  GOV -.- L4
  GOV -.- L5
  classDef lane fill:#F4F8FA,stroke:#29B5E8,color:#11567F
  classDef gov fill:#11567F,stroke:#11567F,color:#FFFFFF
  class L1,L2,L3,L4,L5 lane
  class GOV gov
```
<!-- architecture:end -->

## Talking points
1. **Publish once, in open storage.** Research tables are Snowflake-managed Iceberg, so a partner's Spark or Python job reads the same data without a Snowflake seat.
2. **Protect the data, not each extract.** Birth dates are masked and only externally consented biosamples are visible, whichever engine asks.
3. **Share with least privilege.** Partners connect to one Iceberg REST endpoint, `/polaris/api/catalog`, as a service user with a read-only role and an expiring token; partner summaries hold back small groups.
4. **Answer in the partner's tools.** The research answer is reproducible in Spark or Python, and the expected result is recorded before the partner starts.
5. **Replace the copy, not the conversation.** This is data sharing without the gaps: the partner gets governed access rather than another extract to reconcile.

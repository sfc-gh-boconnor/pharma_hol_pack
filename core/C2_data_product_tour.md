# C2: Data product tour (20 min, all personas, facilitator-led)

A guided look at the end state everyone will be building towards, so each pathway knows where its work fits.

<!-- architecture:start (generated from core/architecture.json by guide/build_guide.py: edit that, not this) -->
```mermaid
flowchart LR
  subgraph L1["1. Sources"]
    direction TB
    L1_1["<b>Source data</b><br/>C0"]
  end
  subgraph L2["2. Open storage"]
    direction TB
    L2_1["<b>Iceberg in RAW_DATA</b><br/>C0, C1"]
  end
  L1 --> L2
  GOV["<b>Govern, across every step</b><br/>"]
  GOV -.- L1
  GOV -.- L2
  classDef lane fill:#F4F8FA,stroke:#29B5E8,color:#11567F
  classDef gov fill:#11567F,stroke:#11567F,color:#FFFFFF
  class L1,L2 lane
  class GOV gov
```
<!-- architecture:end -->

## Talking points
1. **Start from governed sources.** Open Iceberg tables, read-only for attendees.
2. **Build where you work.** Everything attendees create lands in their own schemas.

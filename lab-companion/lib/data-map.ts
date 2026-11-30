export type DataTable = { name: string; grain: string; rows: number }
export type DataProduct = {
  id: string
  name: string
  business: string
  schema: string
  summary: string
  tables: DataTable[]
  modules: string[]
  alsoWorksFor: string
}

export const DATA_PRODUCTS: DataProduct[] = [
  {
    id: "research-estate",
    name: "Clinical research estate",
    business: "Research",
    schema: "RAW_DATA",
    summary: "Synthetic SDTM-style study, participant, safety, laboratory and biosample data published as Iceberg.",
    tables: [
      { name: "STUDY", grain: "one row per study", rows: 3 },
      { name: "DM", grain: "one row per pseudonymised subject", rows: 600 },
      { name: "AE", grain: "one row per adverse event", rows: 1600 },
      { name: "LB", grain: "one row per subject, test and visit", rows: 9600 },
      { name: "EX", grain: "one row per subject exposure period", rows: 600 },
      { name: "BIOSAMPLE", grain: "one row per collected sample", rows: 1800 },
    ],
    modules: ["C0", "GOV1", "GOV2", "DE1", "DA1"],
    alsoWorksFor: "Clinical Operations, Safety and Biosamples",
  },
]

export const JOIN_KEYS = [
  { from: "DM.USUBJID", to: "AE.USUBJID", why: "Link subject demographics to adverse events." },
  { from: "DM.USUBJID", to: "LB.USUBJID", why: "Link subjects to laboratory results." },
  { from: "DM.USUBJID", to: "BIOSAMPLE.USUBJID", why: "Link subjects to consent-aware biosamples." },
  { from: "DM.STUDY_ID", to: "STUDY.STUDY_ID", why: "Add programme and therapeutic-area context." },
]

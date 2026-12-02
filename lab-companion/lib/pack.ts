export const DEMO_ENABLED = true
// Modules that wait for reference models the account pre-trains (banking: DS1 and DS4), and their catch-ups.
// Empty when the pack has none: the setup banner, gate and Fast-forward then never wait for models.
export const MODEL_CODES: string[] = []
export const MODEL_CATCHUPS: string[] = []
export const BUSINESSES = ["Research", "Biosamples", "Safety", "Every business"]

// The lab's identity: a governed research data-sharing environment
export const LAB_TITLE = "Pharma on Snowflake with Cortex Code"
export const LAB_EYEBROW = "Hands-on lab"
export const LAB_DESCRIPTION =
  "A governed research environment for sharing clinical data with partners, protecting participants and answering research questions with AI help."

// The focused lab uses roles, use cases and leaders as entry points; optional packs are retained only for compatibility.
// Optional pack metadata retained for compatibility with existing accounts.
export type Area = { pack: string; title: string; blurb: string; modules: string[]; source?: string }
export const AREAS: Area[] = [
  { pack: "RESEARCH", title: "Research and development", modules: ["C0", "C1", "GOV1", "GOV2", "GOV3", "DE1", "DA1", "DA2", "REG1"],
    blurb: "Share trial data with research partners as governed Iceberg tables, recruit fairly and answer data requests." },
  { pack: "PROCUREMENT", title: "Supply chain and procurement", modules: [],
    blurb: "Coming soon: supplier spend and risk for the active substances the plants buy." },
]

/**
 * The regulations the executive demo maps to Snowflake controls, demo stops and lab modules.
 * Every "duty" line paraphrases only what the linked primary source says; each was read on the
 * date in verifiedOn. Add nothing that isn't in a source.
 */
export type RegId = string

export type Regulation = {
  id: RegId
  name: string
  regulator: string
  duty: string
  source: { label: string; url: string }
  verifiedOn: string
  controls: string[]                       // what Snowflake does, in business words
  demo: { tour: "retail" | "corporate"; stop: string; label: string }[]
  modules: string[]                        // lab modules that build the controls
}

// Template: author this pack's regulations here. Example: reference/banking/lab-companion/lib/regulations.ts
export const REGULATIONS: Regulation[] = []

export const regulationById = (id: string) => REGULATIONS.find((r) => r.id === id)

/**
 * Public UK enforcement for IT failures that stopped payments. Every figure is taken from the FCA
 * Final Notice linked, checked against the PDF on 23 Nov 2026. `regulations` names the related
 * control on this map (our link, not a finding of the notice).
 */
// Enforcement cases that make the regulations real: { firm, when, fine, redress, regulations, what, url }
export const ENFORCEMENT: { firm: string; when: string; fine: number; redress: number; regulations: RegId[]; what: string; url: string }[] = []

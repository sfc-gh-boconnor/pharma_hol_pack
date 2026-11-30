// Per-pack settings: the only place the app's industry-specific switches live.
// Worked examples of a full pack (banking) are in reference/banking/.

/** Shows the Executive demo tab, home cards and use-case demo links. Turn on once the pack has
 *  its own demo (app/demo, lib/demo.ts, lib/demo-stops.ts and a setup/12*_demo SQL set). */
export const DEMO_ENABLED = false

/** The business lines a use case in lib/use-cases.json can belong to (banking: Retail, Corporate). */
export const BUSINESSES = ["Every business"]

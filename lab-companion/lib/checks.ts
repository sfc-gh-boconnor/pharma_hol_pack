// "Check my work" definitions. Each check is ONE SQL statement returning a single
// row with OK (boolean) and DETAIL (string). Checks run with the app's own
// rights (HOL_ADMIN, which inherits HOL_PARTICIPANT), so they can see every
// object an attendee builds. Keep them read-only and fast.
//
// Template: add one entry per module code below. See docs/BUILD_A_PACK.md.

export type Check = {
  id: string
  label: string
  sql: string
  hint: string
  /** Run with the attendee's own rights, for objects in their personal USER$ database. */
  asCaller?: boolean
  /**
   * The SQL has one ? for the attendee's user name. For query-history checks: run as the app, because a
   * caller's-rights session only sees the app's own queries, not what the attendee ran in Cortex Code.
   */
  byUser?: boolean
}

const exists = (schema: string, name: string, extra = "") =>
  `SELECT COUNT(*) > 0 AS OK, COALESCE(MAX(TABLE_TYPE || IFF(IS_DYNAMIC = 'YES', ' (dynamic)', '') || IFF(IS_ICEBERG = 'YES', ' (iceberg)', '')), 'not found') AS DETAIL
   FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = '${schema}' AND TABLE_NAME = '${name}' ${extra}`

const rows = (fqn: string, min = 1) =>
  `SELECT COUNT(*) >= ${min} AS OK, COUNT(*) || ' rows' AS DETAIL FROM ${fqn}`

const show = (showSql: string, what: string) =>
  `${showSql} ->> SELECT COUNT(*) > 0 AS OK, IFF(COUNT(*) > 0, '${what} found', '${what} not found') AS DETAIL FROM $1`

export const CHECKS: Record<string, Check[]> = {
  C0: [
    {
      id: "c0_sources_published",
      label: "The source tables are published as Iceberg",
      sql: `SELECT COUNT_IF(IS_ICEBERG = 'YES') >= 1 AS OK, COUNT_IF(IS_ICEBERG = 'YES') || ' Iceberg tables' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'RAW_DATA'`,
      hint: "Ask the facilitator: setup/02_publish_iceberg.sql has not been run in this account.",
    },
  ],
  EX1: [
    {
      id: "ex1_example",
      label: "Example check: a table exists in RAW_DATA",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' tables' AS DETAIL FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'RAW_DATA'`,
      hint: "Run setup first.",
    },
  ],
  // MODULE_CODE: [{ id: "module_what", label: "...", sql: exists("ANALYTICS", "MY_TABLE"), hint: "..." }],
}

export const ALL_CHECK_IDS = Object.values(CHECKS).flat().map((c) => c.id)

// A module that builds on an earlier one lists the checks that prove the earlier output exists.
// Each needs a Fast-forward catch-up (setup/catchup/, skill hol-catchup).
export const PREREQS: Record<string, Check[]> = {
  C1: [CHECKS.C0[0]],
}

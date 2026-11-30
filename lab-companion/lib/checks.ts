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
  GOV1: [
    {
      id: "gov1_sources",
      label: "Research Iceberg sources are available",
      sql: `SELECT COUNT(*) >= 2 AS OK, COUNT(*) || ' research tables' AS DETAIL FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'RAW_DATA' AND IS_ICEBERG = 'YES'`,
      hint: "Ask the facilitator to run the research data setup.",
    },
  ],
  GOV2: [
    {
      id: "gov2_partner_surface",
      label: "The curated partner surface has no subject identifiers",
      sql: `SELECT COUNT(*) = 6 AS OK, COUNT(*) || ' columns' AS DETAIL FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'RAW_DATA' AND TABLE_NAME = 'PARTNER_STUDY'`,
      hint: "The partner surface is created during the research-sharing setup.",
    },
  ],
  DE1: [
    {
      id: "de1_spark_query",
      label: "The shared research tables return a grouped result",
      sql: `SELECT COUNT(*) >= 6 AS OK, COUNT(*) || ' study-arm rows' AS DETAIL FROM (SELECT STUDY_ID, ARM FROM PHARMA_HOL.RAW_DATA.DM GROUP BY STUDY_ID, ARM)`,
      hint: "Run the Spark query from the DE1 prompt, then check the result.",
    },
  ],
  DA1: [
    {
      id: "da1_research_answer",
      label: "The research question has laboratory and safety results",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' ALT result groups' AS DETAIL FROM (SELECT d.ARM, l.VISIT FROM PHARMA_HOL.RAW_DATA.LB l JOIN PHARMA_HOL.RAW_DATA.DM d ON d.USUBJID = l.USUBJID WHERE l.LBTESTCD = 'ALT' GROUP BY d.ARM, l.VISIT)`,
      hint: "Run the ALT and adverse-event queries from the DA1 prompt.",
    },
  ],
}

export const ALL_CHECK_IDS = Object.values(CHECKS).flat().map((c) => c.id)

// A module that builds on an earlier one lists the checks that prove the earlier output exists.
// Each needs a Fast-forward catch-up (setup/catchup/, skill hol-catchup).
export const PREREQS: Record<string, Check[]> = {
  C1: [CHECKS.C0[0]],
}

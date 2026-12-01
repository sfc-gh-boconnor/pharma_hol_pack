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

// P0's result: the engine exchanges partner A's token and gets the catalogue config, the token has time left, and
// the console's address is recorded. The function fails if the engine was never installed, which counts as not ready.
const PARTNER_READY_SQL = `SELECT PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG('config', ''):status::INT = 200
         AND (SELECT MAX(EXPIRES_AT) FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS) > CURRENT_TIMESTAMP()
         AND (SELECT COUNT(*) FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_CONSOLE_URL') = 1 AS OK,
       'catalogue ' || PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG('config', ''):status::VARCHAR || ', token expires '
         || COALESCE((SELECT TO_VARCHAR(MAX(EXPIRES_AT), 'YYYY-MM-DD') FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS), 'never issued') AS DETAIL`

export const CHECKS: Record<string, Check[]> = {
  P0: [
    {
      id: "p0_partner_ready",
      label: "The partner engine reaches the catalogue with a valid token",
      sql: PARTNER_READY_SQL,
      hint: "Run `/pharma-partner-setup` in Cortex Code Desktop and wait for \"Partner side ready\", then check again.",
    },
  ],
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
    {
      id: "gov1_deidentified_view",
      label: "The de-identified subjects are a dynamic Iceberg table with an age band and no birth date",
      sql: `SELECT COUNT_IF(c.COLUMN_NAME = 'AGE_BAND') = 1 AND COUNT_IF(c.COLUMN_NAME IN ('BIRTH_DATE', 'RFSTDTC')) = 0
                   AND MAX(t.IS_DYNAMIC) = 'YES' AND MAX(t.IS_ICEBERG) = 'YES' AS OK,
                   COALESCE(MAX(IFF(t.IS_DYNAMIC = 'YES' AND t.IS_ICEBERG = 'YES', 'dynamic Iceberg table', t.TABLE_TYPE)), 'not found') || ', ' || COUNT(c.COLUMN_NAME) || ' columns' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES t
            LEFT JOIN PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS c ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
            WHERE t.TABLE_SCHEMA = 'GOVERNANCE' AND t.TABLE_NAME = 'DM_DEIDENTIFIED'`,
      hint: "Create PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED as a dynamic Iceberg table (drop the old view first), with an AGE_BAND column and no BIRTH_DATE or RFSTDTC.",
    },
    {
      id: "gov1_small_cells",
      label: "Every study, age band and sex group holds at least 5 subjects, and the site is gone",
      sql: `SELECT MIN(N) >= 5 AND (SELECT COUNT(*) FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'DM_DEIDENTIFIED' AND COLUMN_NAME = 'SITE_ID') = 0 AS OK,
                   'smallest group ' || MIN(N) || ', ' || COUNT_IF(N < 5) || ' groups under 5' AS DETAIL
            FROM (SELECT COUNT(*) AS N FROM PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED GROUP BY STUDY_ID, AGE_BAND, SEX)`,
      hint: "Recreate DM_DEIDENTIFIED without SITE_ID and with the age bands merged into under 30, 30s, 40s, 50s and 60 and over.",
    },
    {
      id: "gov1_pseudonymised",
      label: "No direct identifiers, and every subject ID is a study code",
      sql: `SELECT (SELECT COUNT(*) FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'DM_DEIDENTIFIED'
                     AND COLUMN_NAME IN ('BIRTH_DATE', 'RFSTDTC', 'SITE_ID', 'NAME', 'INITIALS')) = 0
                   AND COUNT_IF(NOT RLIKE(USUBJID, 'SUBJ-[0-9]{5}')) = 0 AND COUNT(*) = 600 AS OK,
                   COUNT(*) || ' subjects, ' || COUNT_IF(NOT RLIKE(USUBJID, 'SUBJ-[0-9]{5}')) || ' IDs that are not study codes' AS DETAIL
            FROM PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED`,
      hint: "Remove any birth date, visit date, site or name column from DM_DEIDENTIFIED, and keep USUBJID as the study code.",
    },
  ],
  GOV2: [
    {
      id: "gov2_partner_summary",
      label: "The partner summary has no subject identifier",
      sql: `SELECT COUNT(*) >= 5 AND COUNT_IF(COLUMN_NAME = 'USUBJID') = 0 AS OK, COUNT(*) || ' columns' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'PARTNER_AE_SUMMARY'`,
      hint: "Create PHARMA_HOL.GOVERNANCE.PARTNER_AE_SUMMARY with study, arm, severity, events and subjects affected, and without USUBJID.",
    },
  ],
  GOV3: [
    {
      id: "gov3_request_delivered",
      label: "An approved request is shared as a dynamic Iceberg table the partner can read",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' approved request table(s) in PARTNER_PRODUCTS' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS r
            JOIN PHARMA_HOL.INFORMATION_SCHEMA.TABLES t
              ON 'PHARMA_HOL.' || t.TABLE_SCHEMA || '.' || t.TABLE_NAME = r.TABLE_NAME AND t.IS_DYNAMIC = 'YES' AND t.IS_ICEBERG = 'YES'
            WHERE r.STATUS = 'APPROVED'`,
      hint: "On the **Requests** page, open a request that is waiting for you and press **Approve and share**.",
    },
    {
      id: "gov3_request_rejected",
      label: "A phone request was rejected with a reason",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' rejected phone request(s)' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE CHANNEL = 'phone' AND STATUS = 'REJECTED' AND TRIM(COALESCE(DECISION_REASON, '')) <> ''`,
      hint: "Log a phone request on the **Requests** page, then press **Reject** with a reason.",
    },
  ],
  DE1: [
    {
      id: "de1_arm_counts",
      label: "The expected subject counts are recorded by study and arm",
      sql: `SELECT COUNT(*) = 9 AND SUM(SUBJECTS) = 600 AS OK, COUNT(*) || ' study-arm rows, ' || COALESCE(SUM(SUBJECTS), 0) || ' subjects' AS DETAIL FROM PHARMA_HOL.ANALYTICS.ARM_COUNTS`,
      hint: "Create PHARMA_HOL.ANALYTICS.ARM_COUNTS with one row per study and arm and a SUBJECTS column.",
    },
  ],
  DE2: [
    {
      id: "de2_connection_sheet",
      label: "The Spark connection sheet lists the partner's settings",
      sql: `SELECT COUNT(*) = 8 AND COUNT_IF(VALUE LIKE '%/polaris/api/catalog%') >= 2 AS OK, COUNT(*) || ' settings' AS DETAIL FROM PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET`,
      hint: "Create PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET with eight settings, including the catalogue address and the token endpoint.",
    },
    {
      id: "de2_partner_ready",
      label: "The partner role can read the research tables",
      sql: `SELECT COUNT(*) >= 7 AS OK, COUNT(*) || ' tables readable by PARTNER_READER' AS DETAIL FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLE_PRIVILEGES WHERE GRANTEE = 'PARTNER_READER' AND PRIVILEGE_TYPE = 'SELECT' AND TABLE_SCHEMA = 'RAW_DATA'`,
      hint: "Ask the facilitator to run the research data setup, which grants the partner role read access.",
    },
  ],
  DA1: [
    {
      id: "da1_alt_signal",
      label: "Mean ALT is compared by treatment arm and visit",
      sql: `SELECT COUNT(*) = 12 AS OK, COUNT(*) || ' arm-visit rows' AS DETAIL FROM PHARMA_HOL.ANALYTICS.ALT_BY_ARM_VISIT`,
      hint: "Create PHARMA_HOL.ANALYTICS.ALT_BY_ARM_VISIT with one row per arm and visit.",
    },
    {
      id: "da1_ae_severity",
      label: "Adverse events are counted by severity",
      sql: `SELECT COUNT(*) = 3 AS OK, COUNT(*) || ' severities' AS DETAIL FROM PHARMA_HOL.ANALYTICS.AE_BY_SEVERITY`,
      hint: "Create PHARMA_HOL.ANALYTICS.AE_BY_SEVERITY with one row per severity.",
    },
  ],
}

export const ALL_CHECK_IDS = Object.values(CHECKS).flat().map((c) => c.id)

// A module that builds on an earlier one lists the checks that prove the earlier output exists.
// Each needs a Fast-forward catch-up (setup/catchup/, skill hol-catchup).
const deidentifiedReady = (id: string): Check => ({
  id,
  label: "The de-identified subject table is ready",
  sql: `SELECT COUNT(*) = 600 AS OK, COUNT(*) || ' subjects' AS DETAIL FROM PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED`,
  hint: "Press **Fast-forward** on this page to build the de-identified subject table, then check again.",
})

const partnerReady = (id: string): Check => ({
  id,
  label: "The partner side is set up (P0)",
  sql: PARTNER_READY_SQL,
  hint: "Run the partner setup (P0) first: `/pharma-partner-setup` in Cortex Code Desktop.",
})

export const PREREQS: Record<string, Check[]> = {
  C1: [CHECKS.C0[0]],
  GOV2: [deidentifiedReady("gov2_prerequisite"), partnerReady("gov2_partner_prerequisite")],
  DE1: [deidentifiedReady("de1_prerequisite"), partnerReady("de1_partner_prerequisite")],
  DE2: [partnerReady("de2_partner_prerequisite")],
  GOV3: [partnerReady("gov3_partner_prerequisite")],
  DA1: [deidentifiedReady("da1_prerequisite")],
}

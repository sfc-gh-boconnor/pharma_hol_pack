// Server-only: fixed SQL for the executive research-sharing tour.
import { querySnowflake } from "@/lib/snowflake"
import { EXEC_QUERIES } from "@/lib/demo-exec"

const I = "PHARMA_DEMO.INSIGHTS"
const E = "PHARMA_DEMO.EXEC"
const O = "PHARMA_HOL.ONTOLOGY"
const M = "PHARMA_HOL.MASTER"
const R = "PHARMA_HOL.RAW_DATA"
// Access history for the research Iceberg tables (SNOWFLAKE.ACCOUNT_USAGE, a few minutes behind). Reads by an outside
// engine through the catalogue have no SQL query behind them, which is how they are told apart from Snowflake SQL.
// QUERY_HISTORY is cut to the same window before the join: unfiltered, the two queries took about 15 seconds.
const ACCESS_FROM = `FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY ah
  LEFT JOIN (SELECT QUERY_ID FROM SNOWFLAKE.ACCOUNT_USAGE.QUERY_HISTORY WHERE START_TIME > DATEADD(day, -8, CURRENT_TIMESTAMP())) qh ON qh.QUERY_ID = ah.QUERY_ID,
  LATERAL FLATTEN(ah.BASE_OBJECTS_ACCESSED) f
  WHERE ah.QUERY_START_TIME > DATEADD(day, -7, CURRENT_TIMESTAMP()) AND f.value:objectName::VARCHAR ILIKE 'PHARMA_HOL.RAW_DATA.%'
  AND ah.USER_NAME NOT IN ('EMERGENCY_SERVICE_USER', 'DATAOPS_SERVICE_ADMIN', 'SYSTEM', 'USER')
  AND ah.USER_NAME NOT LIKE 'MANAGED_SERVICE%'`
const ACCESS_HOW = `IFF(qh.QUERY_ID IS NULL, 'Iceberg REST catalogue (outside engine)', 'Snowflake SQL')`
const ACCESS_SUMMARY = `SELECT ah.USER_NAME AS WHO, ${ACCESS_HOW} AS HOW, SPLIT_PART(f.value:objectName::VARCHAR, '.', 3) AS TABLE_READ,
  COUNT(*) AS READS, COUNT_IF(ARRAY_SIZE(ah.POLICIES_REFERENCED) > 0) AS READS_WITH_POLICY,
  TO_VARCHAR(MAX(ah.QUERY_START_TIME), 'YYYY-MM-DD HH24:MI') AS LAST_READ
  ${ACCESS_FROM} GROUP BY 1, 2, 3 ORDER BY READS DESC, LAST_READ DESC LIMIT 12`
const ACCESS_LATEST = `SELECT TO_VARCHAR(ah.QUERY_START_TIME, 'MM-DD HH24:MI') AS READ_AT, ah.USER_NAME AS WHO, ${ACCESS_HOW} AS HOW,
  SPLIT_PART(f.value:objectName::VARCHAR, '.', 3) AS TABLE_READ,
  COALESCE(NULLIF(REGEXP_REPLACE(ARRAY_TO_STRING(ARRAY_DISTINCT(REGEXP_SUBSTR_ALL(TO_VARCHAR(ah.POLICIES_REFERENCED), '"policyName":"([^"]+)"', 1, 1, 'e')), ', '), '[A-Z_]+[.][A-Z_]+[.]', ''), ''), 'none') AS POLICIES_APPLIED
  ${ACCESS_FROM} ORDER BY ah.QUERY_START_TIME DESC LIMIT 8`

// Partner onboarding (share-demo/onboard_partner.sh writes PARTNER_REGISTRY; the token itself is never stored there).
const S = "PHARMA_HOL.SHARE_APPS"
const PARTNERS = `SELECT PARTNER, ROLE_NAME AS ROLE, TABLES, DAYS AS TOKEN_DAYS, TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') AS TOKEN_EXPIRES FROM ${S}.PARTNER_REGISTRY
  UNION ALL SELECT 'Partner A (analytics)', 'PARTNER_READER', 'all seven', DAYS, TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') FROM ${S}.PARTNER_PAT_STATUS
  UNION ALL SELECT 'Partner B (collaborator)', 'PARTNER_COLLAB', 'all seven, once granted', DAYS, TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') FROM ${S}.PARTNER_COLLAB_PAT_STATUS`
const ACCESS_PACK = `WITH p AS (SELECT * FROM ${S}.PARTNER_REGISTRY ORDER BY ISSUED_AT DESC LIMIT 1),
  h AS (SELECT 'https://' || LOWER(REPLACE(CURRENT_ORGANIZATION_NAME() || '-' || CURRENT_ACCOUNT_NAME(), '_', '-')) || '.snowflakecomputing.com/polaris/api/catalog' AS URI)
  SELECT SETTING, VALUE FROM (
    SELECT 1 AS N, 'Partner' AS SETTING, PARTNER AS VALUE FROM p
    UNION ALL SELECT 2, 'Iceberg REST catalogue', URI FROM h
    UNION ALL SELECT 3, 'Token endpoint', URI || '/v1/oauth/tokens' FROM h
    UNION ALL SELECT 4, 'Warehouse and namespace', 'PHARMA_HOL, RAW_DATA'
    UNION ALL SELECT 5, 'Tables', TABLES FROM p
    UNION ALL SELECT 6, 'Role scope', 'session:role:' || ROLE_NAME FROM p
    UNION ALL SELECT 7, 'Service user', USER_NAME FROM p
    UNION ALL SELECT 8, 'Token', '•••• sent separately, shown once when issued' FROM p
    UNION ALL SELECT 9, 'Token valid', DAYS || ' days, until ' || TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') FROM p
  ) ORDER BY N`

export const STOP_QUERIES: Record<string, Record<string, string>> = {
  "research-estate": {
    estate: `SELECT * FROM ${I}.RESEARCH_ESTATE ORDER BY RECORDS DESC`,
    by_study: `SELECT d.STUDY_ID AS STUDY, s.STUDY_TITLE AS TITLE, s.PHASE, s.STATUS,
        COUNT(DISTINCT d.USUBJID) AS SUBJECTS, COUNT(DISTINCT d.SITE_ID) AS SITES,
        (SELECT COUNT(*) FROM ${R}.AE a JOIN ${R}.DM x ON x.USUBJID = a.USUBJID WHERE x.STUDY_ID = d.STUDY_ID) AS ADVERSE_EVENTS,
        (SELECT COUNT(*) FROM ${R}.LB l JOIN ${R}.DM x ON x.USUBJID = l.USUBJID WHERE x.STUDY_ID = d.STUDY_ID) AS LAB_RESULTS,
        (SELECT COUNT(*) FROM ${R}.BIOSAMPLE b JOIN ${R}.DM x ON x.USUBJID = b.USUBJID WHERE x.STUDY_ID = d.STUDY_ID) AS BIOSAMPLES,
        (SELECT COUNT(*) FROM ${R}.BIOSAMPLE b JOIN ${R}.DM x ON x.USUBJID = b.USUBJID WHERE x.STUDY_ID = d.STUDY_ID AND b.CONSENT_EXTERNAL_SHARING) AS SHAREABLE_BIOSAMPLES
      FROM ${R}.DM d JOIN ${R}.STUDY s ON s.STUDY_ID = d.STUDY_ID
      GROUP BY d.STUDY_ID, s.STUDY_TITLE, s.PHASE, s.STATUS ORDER BY d.STUDY_ID`,
    adverse_events_by_severity: `SELECT x.STUDY_ID AS STUDY, a.AESEV AS SEVERITY, COUNT(*) AS EVENTS, COUNT_IF(a.AESER = 'Y') AS SERIOUS
      FROM ${R}.AE a JOIN ${R}.DM x ON x.USUBJID = a.USUBJID GROUP BY 1, 2 ORDER BY 1, 2`,
    biosamples_by_consent: `SELECT SAMPLE_TYPE, COUNT(*) AS SAMPLES, COUNT_IF(CONSENT_EXTERNAL_SHARING) AS SHAREABLE_WITH_PARTNERS,
        COUNT_IF(CONSENT_RESEARCH_USE) AS RESEARCH_USE_CONSENTED
      FROM ${R}.BIOSAMPLE GROUP BY 1 ORDER BY SAMPLES DESC`,
  },
  "research-engines": { results: `SELECT * FROM ${I}.ENGINE_RESULTS ORDER BY ENGINE` },
  "research-privacy": { controls: `SELECT * FROM ${I}.PRIVACY_RESULTS ORDER BY CONTROL` },
  "research-access": { who_read_what: ACCESS_SUMMARY, latest_reads: ACCESS_LATEST },
  "research-onboarding": { partners_with_access: PARTNERS, access_pack_for_the_newest_partner: ACCESS_PACK },
  // the research ontology: the words people use, mapped to governed concepts (setup/03c_ontology.sql)
  "research-ontology": {
    words_people_use: `SELECT TERM AS SOMEONE_ASKS_FOR, NAME AS GOVERNED_CONCEPT, KIND, BODY_SYSTEM
      FROM ${O}.TERM_LOOKUP WHERE TERM <> LOWER(NAME) AND ADDED_BY = 'ontology'
        AND NAME IN ('Adverse Event', 'Adverse Events Count', 'Asthma', 'Type 2 Diabetes', 'Age Band', 'Eligible People')
      ORDER BY KIND, GOVERNED_CONCEPT, SOMEONE_ASKS_FOR LIMIT 14`,
    conditions_by_body_system: `SELECT BODY_SYSTEM, COUNT(*) AS CONDITIONS, LISTAGG(CONDITION, ', ') WITHIN GROUP (ORDER BY CONDITION) AS INCLUDES
      FROM ${O}.BODY_SYSTEM GROUP BY BODY_SYSTEM ORDER BY CONDITIONS DESC, BODY_SYSTEM`,
    where_each_metric_lives: `SELECT NAME AS METRIC, SPLIT_PART(OBJECT_NAME, '.', -1) AS IN_THE_SEMANTIC_VIEW, REQUEST_KEY AS DATA_REQUEST_KEY
      FROM ${O}.REPRESENTATION WHERE TYPE = 'IMPLEMENTS' ORDER BY DOMAIN, NAME`,
  },
  // one company: NOVA-202 through research sharing, clinical operations and finance (the pharma master data)
  "research-one-company": {
    the_study: `SELECT s.STUDY_ID, s.STUDY_TITLE, c.GENERIC_NAME || ' (' || c.COMPOUND_ID || ')' AS COMPOUND, s.PHASE, s.STATUS
      FROM ${M}.STUDY s JOIN ${M}.COMPOUND c ON c.COMPOUND_ID = s.INVESTIGATIONAL_PRODUCT WHERE s.STUDY_ID = 'NOVA-202'`,
    across_the_business: `SELECT 1 AS N, 'Research and development' AS AREA, 'Partner data sharing' AS WHERE_IT_APPEARS,
        (SELECT COUNT(*) FROM PHARMA_HOL.RAW_DATA.DM WHERE STUDY_ID = 'NOVA-202') || ' subjects at 12 sites, shared as Iceberg tables' AS WHAT
      UNION ALL SELECT 2, 'Clinical operations', 'Clinical trials app',
        COUNT(*) || ' sites and ' || COUNT(DISTINCT PRINCIPAL_INVESTIGATOR_ID) || ' investigators the site engagement team works with'
        FROM ${M}.STUDY_SITE WHERE STUDY_ID = 'NOVA-202' AND SOURCE = 'Clinical trials app'
      UNION ALL SELECT 3, 'Manufacturing and finance', 'Product costing app',
        LISTAGG(DESCRIPTION, ' and ') WITHIN GROUP (ORDER BY PRODUCT_ID) || ', costed every month'
        FROM ${M}.PRODUCT WHERE COMPOUND_ID = 'NVX-202'
      ORDER BY N`,
  },
  "research-next-steps": { next: `SELECT * FROM ${E}.NEXT_STEPS ORDER BY STEP_NO` },
}

// The access stop shows a snapshot, so it opens at once: new reads take minutes to reach ACCESS_HISTORY anyway.
// A snapshot older than ACCESS_STALE_MIN is refreshed in the background; Refresh on the stop reads it again now.
const ACCESS_SNAPSHOT = `${E}.ACCESS_SNAPSHOT`
const ACCESS_STALE_MIN = 5
let accessRefresh: Promise<Record<string, Record<string, unknown>[]>> | null = null

function refreshAccess() {
  accessRefresh ??= (async () => {
    try {
      const [summary, latest] = await Promise.all([querySnowflake(ACCESS_SUMMARY), querySnowflake(ACCESS_LATEST)])
      const data = { who_read_what: summary, latest_reads: latest }
      await querySnowflake(`CREATE TABLE IF NOT EXISTS ${ACCESS_SNAPSHOT} (TAKEN_AT TIMESTAMP_LTZ, DATA VARIANT)`)
      await querySnowflake(`DELETE FROM ${ACCESS_SNAPSHOT}`)
      await querySnowflake(`INSERT INTO ${ACCESS_SNAPSHOT} SELECT CURRENT_TIMESTAMP(), PARSE_JSON(?)`, { binds: [JSON.stringify(data)] })
      return { ...data, as_of: [{ TAKEN_AT: "just now" }] }
    } finally {
      accessRefresh = null
    }
  })()
  return accessRefresh
}

async function accessData(refresh: boolean) {
  if (refresh) return refreshAccess()
  let rows: Record<string, unknown>[] = []
  try {
    rows = await querySnowflake(`SELECT DATA, TO_VARCHAR(TAKEN_AT, 'HH24:MI') AS TAKEN, DATEDIFF(minute, TAKEN_AT, CURRENT_TIMESTAMP()) AS AGE_MIN FROM ${ACCESS_SNAPSHOT}`)
  } catch {
    // no snapshot table yet: the first visit builds it
  }
  if (!rows[0]) return refreshAccess()
  const age = Number(rows[0].AGE_MIN)
  if (age >= ACCESS_STALE_MIN) refreshAccess().catch((e) => console.error(new Date().toISOString(), "[demo] access refresh failed", e))
  const data = typeof rows[0].DATA === "string" ? JSON.parse(rows[0].DATA) : rows[0].DATA
  return { ...data, as_of: [{ TAKEN_AT: `${rows[0].TAKEN} (${age} min ago${age >= ACCESS_STALE_MIN ? ", refreshing in the background" : ""})` }] }
}

export async function stopData(stop: string, opts: { refresh?: boolean } = {}): Promise<Record<string, Record<string, unknown>[]> | null> {
  if (stop === "research-access") return accessData(Boolean(opts.refresh))
  const queries = STOP_QUERIES[stop] ?? EXEC_QUERIES[stop]
  if (!queries) return null
  const entries = await Promise.all(Object.entries(queries).map(async ([k, sql]) => [k, await querySnowflake(sql)] as const))
  return Object.fromEntries(entries)
}

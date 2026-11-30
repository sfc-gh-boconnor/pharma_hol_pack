// Server-only: fixed SQL for the executive research-sharing tour.
import { querySnowflake } from "@/lib/snowflake"

const I = "PHARMA_DEMO.INSIGHTS"
const E = "PHARMA_DEMO.EXEC"
// Access history for the research Iceberg tables (SNOWFLAKE.ACCOUNT_USAGE, up to a few hours behind). Reads by an outside
// engine through the catalogue have no SQL query behind them, which is how they are told apart from Snowflake SQL.
const ACCESS_FROM = `FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY ah
  LEFT JOIN SNOWFLAKE.ACCOUNT_USAGE.QUERY_HISTORY qh ON qh.QUERY_ID = ah.QUERY_ID,
  LATERAL FLATTEN(ah.BASE_OBJECTS_ACCESSED) f
  WHERE ah.QUERY_START_TIME > DATEADD(day, -7, CURRENT_TIMESTAMP()) AND f.value:objectName::VARCHAR ILIKE 'PHARMA_HOL.RAW_DATA.%'`
const ACCESS_HOW = `IFF(qh.QUERY_ID IS NULL, 'Iceberg REST catalogue (outside engine)', 'Snowflake SQL')`
const ACCESS_SUMMARY = `SELECT ah.USER_NAME AS WHO, ${ACCESS_HOW} AS HOW, SPLIT_PART(f.value:objectName::VARCHAR, '.', 3) AS TABLE_READ,
  COUNT(*) AS READS, COUNT_IF(ARRAY_SIZE(ah.POLICIES_REFERENCED) > 0) AS READS_WITH_POLICY,
  TO_VARCHAR(MAX(ah.QUERY_START_TIME), 'YYYY-MM-DD HH24:MI') AS LAST_READ
  ${ACCESS_FROM} GROUP BY 1, 2, 3 ORDER BY READS DESC, LAST_READ DESC LIMIT 12`
const ACCESS_LATEST = `SELECT TO_VARCHAR(ah.QUERY_START_TIME, 'MM-DD HH24:MI') AS READ_AT, ah.USER_NAME AS WHO, ${ACCESS_HOW} AS HOW,
  SPLIT_PART(f.value:objectName::VARCHAR, '.', 3) AS TABLE_READ,
  COALESCE(NULLIF(REGEXP_REPLACE(ARRAY_TO_STRING(ARRAY_DISTINCT(REGEXP_SUBSTR_ALL(TO_VARCHAR(ah.POLICIES_REFERENCED), '"policyName":"([^"]+)"', 1, 1, 'e')), ', '), '[A-Z_]+[.][A-Z_]+[.]', ''), ''), 'none') AS POLICIES_APPLIED
  ${ACCESS_FROM} ORDER BY ah.QUERY_START_TIME DESC LIMIT 8`

export const STOP_QUERIES: Record<string, Record<string, string>> = {
  "research-estate": { estate: `SELECT * FROM ${I}.RESEARCH_ESTATE ORDER BY RECORDS DESC` },
  "research-engines": { results: `SELECT * FROM ${I}.ENGINE_RESULTS ORDER BY ENGINE` },
  "research-privacy": { controls: `SELECT * FROM ${I}.PRIVACY_RESULTS ORDER BY CONTROL` },
  "research-access": { who_read_what: ACCESS_SUMMARY, latest_reads: ACCESS_LATEST },
  "research-onboarding": { next: `SELECT * FROM ${E}.NEXT_STEPS WHERE STEP_NO <= 3 ORDER BY STEP_NO` },
  "research-next-steps": { next: `SELECT * FROM ${E}.NEXT_STEPS ORDER BY STEP_NO` },
}
export async function stopData(stop: string): Promise<Record<string, Record<string, unknown>[]> | null> {
  const queries = STOP_QUERIES[stop]
  if (!queries) return null
  const entries = await Promise.all(Object.entries(queries).map(async ([k, sql]) => [k, await querySnowflake(sql)] as const))
  return Object.fromEntries(entries)
}

// Server-only: fixed SQL for the executive research-sharing tour.
import { querySnowflake } from "@/lib/snowflake"

const I = "PHARMA_DEMO.INSIGHTS"
const E = "PHARMA_DEMO.EXEC"
export const STOP_QUERIES: Record<string, Record<string, string>> = {
  "research-estate": { estate: `SELECT * FROM ${I}.RESEARCH_ESTATE ORDER BY RECORDS DESC` },
  "research-engines": { results: `SELECT * FROM ${I}.ENGINE_RESULTS ORDER BY ENGINE` },
  "research-privacy": { controls: `SELECT * FROM ${I}.PRIVACY_RESULTS ORDER BY CONTROL` },
  "research-onboarding": { next: `SELECT * FROM ${E}.NEXT_STEPS WHERE STEP_NO <= 3 ORDER BY STEP_NO` },
  "research-next-steps": { next: `SELECT * FROM ${E}.NEXT_STEPS ORDER BY STEP_NO` },
}
export async function stopData(stop: string): Promise<Record<string, Record<string, unknown>[]> | null> {
  const queries = STOP_QUERIES[stop]
  if (!queries) return null
  const entries = await Promise.all(Object.entries(queries).map(async ([k, sql]) => [k, await querySnowflake(sql)] as const))
  return Object.fromEntries(entries)
}

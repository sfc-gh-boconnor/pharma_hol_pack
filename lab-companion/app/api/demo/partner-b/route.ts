/**
 * /api/demo/partner-b - the executive demo's second-partner walk-through.
 *   GET  ?view=status   whether partner B holds its grants ("default", "granted" or "partial")
 *   GET                 the status plus what each partner reads now, through the partner engine
 *   POST {action}       "grant" or "reset" (reset to default): only these two narrow procedures run
 */
import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

const GRANT_SQL = ["STUDY", "SITE", "DM", "EX", "AE", "LB", "BIOSAMPLE"].map((t) => `GRANT SELECT ON ICEBERG TABLE PHARMA_HOL.RAW_DATA.${t} TO ROLE PARTNER_COLLAB;`)
const RESET_SQL = GRANT_SQL.map((s) => s.replace("GRANT", "REVOKE").replace(" TO ROLE ", " FROM ROLE "))
const BIRTH_DATES = "SELECT USUBJID, BIRTH_DATE FROM RAW_DATA.DM ORDER BY USUBJID LIMIT 3"
const BIOSAMPLES = "SELECT COUNT(*) AS VISIBLE_SAMPLES FROM RAW_DATA.BIOSAMPLE"
const TABLES = "SHOW TABLES IN RAW_DATA"

type EngineResult = { columns?: string[]; rows?: (string | null)[][]; error?: string }

async function status(): Promise<string> {
  const rows = await querySnowflake("CALL PHARMA_HOL.SHARE_APPS.PARTNER_B_STATUS()")
  return String(Object.values(rows[0] ?? {})[0] ?? "unknown")
}

async function asPartner(who: "a" | "b", sql: string): Promise<EngineResult> {
  try {
    const rows = await querySnowflake("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_QUERY_AS(?, ?) AS R", { binds: [who, sql] })
    const value = Object.values(rows[0] ?? {})[0]
    return (typeof value === "string" ? JSON.parse(value) : value) as EngineResult
  } catch (e) {
    return { error: String(e).slice(0, 300) }
  }
}

async function partnerView(who: "a" | "b") {
  // one at a time: the engine runs one partner's catalogue at a time
  const tables = await asPartner(who, TABLES)
  const births = await asPartner(who, BIRTH_DATES)
  const samples = await asPartner(who, BIOSAMPLES)
  return {
    tablesVisible: tables.rows ? tables.rows.length : null,
    birthDates: births.rows ?? null,
    birthDatesError: births.error ?? null,
    biosamples: samples.rows ? Number(samples.rows[0]?.[0]) : null,
    biosamplesError: samples.error ?? null,
  }
}

async function tokens() {
  const read = async (table: string) => {
    try {
      const rows = await querySnowflake(`SELECT DAYS, TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD') AS EXPIRES FROM PHARMA_HOL.SHARE_APPS.${table} ORDER BY ISSUED_AT DESC LIMIT 1`)
      return rows[0] ? { days: Number(rows[0].DAYS), expires: String(rows[0].EXPIRES) } : null
    } catch {
      return null
    }
  }
  return { a: await read("PARTNER_PAT_STATUS"), b: await read("PARTNER_COLLAB_PAT_STATUS") }
}

export async function GET(req: Request) {
  try {
    const current = await status()
    if (new URL(req.url).searchParams.get("view") === "status") return Response.json({ status: current, tokens: await tokens() })
    const a = await partnerView("a")
    const b = await partnerView("b")
    return Response.json({ status: current, a, b })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const { action } = (await req.json().catch(() => ({}))) as { action?: string }
  if (action !== "grant" && action !== "reset") return Response.json({ error: "Unknown action." }, { status: 400 })
  try {
    await querySnowflake(action === "grant" ? "CALL PHARMA_HOL.SHARE_APPS.GRANT_PARTNER_B()" : "CALL PHARMA_HOL.SHARE_APPS.RESET_PARTNER_B()")
    return Response.json({ status: await status(), ran: action === "grant" ? GRANT_SQL : RESET_SQL })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

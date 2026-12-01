/**
 * /api/demo/partner-b - the executive demo's second-partner walk-through.
 *   GET  ?view=status   whether partner B holds its grants ("default", "granted" or "partial")
 *   GET                 the status plus what each partner reads, through the partner engine. The last read for each state
 *                       (default or granted) is kept in SETUP_CONFIG, because six engine reads take 30 to 50 seconds and
 *                       only Grant or Reset changes them; ?live=1 reads again and refreshes the copy
 *   POST {action}       "grant" or "reset" (reset to default): only these two narrow procedures run
 */
import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

const GRANT_SQL = ["STUDY", "SITE", "DM", "EX", "AE", "LB", "BIOSAMPLE"].map((t) => `GRANT SELECT ON ICEBERG TABLE PHARMA_HOL.RAW_DATA.${t} TO ROLE PARTNER_COLLAB;`)
const RESET_SQL = GRANT_SQL.map((s) => s.replace("GRANT", "REVOKE").replace(" TO ROLE ", " FROM ROLE "))
const BIRTH_DATES = "SELECT USUBJID, BIRTH_DATE FROM RAW_DATA.DM ORDER BY USUBJID LIMIT 3"
const BIOSAMPLES = "SELECT COUNT(*) AS VISIBLE_SAMPLES FROM RAW_DATA.BIOSAMPLE"
const TABLES = "SHOW TABLES IN RAW_DATA"

type EngineResult = { columns?: string[]; rows?: (string | null)[][]; error?: string; failed?: boolean }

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
    return { error: String(e).slice(0, 300), failed: true }
  }
}

async function partnerView(who: "a" | "b") {
  // the engine runs one Spark query at a time; sending them together overlaps the Snowflake side of each call
  const [tables, births, samples] = await Promise.all([asPartner(who, TABLES), asPartner(who, BIRTH_DATES), asPartner(who, BIOSAMPLES)])
  return {
    tablesVisible: tables.rows ? tables.rows.length : null,
    birthDates: births.rows ?? null,
    birthDatesError: births.error ?? null,
    biosamples: samples.rows ? Number(samples.rows[0]?.[0]) : null,
    biosamplesError: samples.error ?? null,
    failed: Boolean(tables.failed || births.failed || samples.failed),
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

const cacheKey = (state: string) => `PARTNER_VIEWS_${state.toUpperCase().replace(/[^A-Z]/g, "")}`

async function cached(state: string) {
  const rows = await querySnowflake("SELECT VALUE FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = ?", { binds: [cacheKey(state)] })
  const value = rows[0]?.VALUE
  return value ? JSON.parse(String(value)) : null
}

async function readLive(state: string) {
  const [a, b] = await Promise.all([partnerView("a"), partnerView("b")])
  const views = { a, b, readAt: new Date().toISOString() }
  // keep it only when every engine call answered (a refusal is an answer; a failed call isn't), so a hiccup isn't replayed
  if (!a.failed && !b.failed) {
    await querySnowflake("DELETE FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = ?", { binds: [cacheKey(state)] })
    await querySnowflake("INSERT INTO PHARMA_HOL.LAB.SETUP_CONFIG (KEY, VALUE) VALUES (?, ?)", { binds: [cacheKey(state), JSON.stringify(views)] })
  }
  return views
}

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams
    const current = await status()
    if (params.get("view") === "status") return Response.json({ status: current, tokens: await tokens() })
    const saved = params.get("live") === "1" ? null : await cached(current)
    const views = saved ?? (await readLive(current))
    return Response.json({ status: current, ...views, fromCache: Boolean(saved) })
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

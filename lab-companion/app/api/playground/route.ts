import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

// Research playground: the partner engine (inside the partner compute pool) makes the catalogue calls with the
// partner's PAT. This route only asks it, through the ENGINE_CATALOG function, and returns what it sent and got back.
const OPS = new Set(["config", "namespaces", "tables", "table"])
const TABLE = /^[A-Za-z][A-Za-z0-9_]{0,127}$/

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams
  const op = params.get("op") ?? "status"

  if (op === "status") {
    const rows = await querySnowflake(
      "SELECT TOKEN_NAME, DAYS, ISSUED_AT::VARCHAR AS ISSUED_AT, EXPIRES_AT::VARCHAR AS EXPIRES_AT, EXPIRES_AT < CURRENT_TIMESTAMP() AS EXPIRED FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS ORDER BY ISSUED_AT DESC LIMIT 1",
    )
    const link = await querySnowflake("SELECT MAX(VALUE) AS URL FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_CONSOLE_URL'")
    return Response.json({ token: rows[0] ?? null, consoleUrl: (Object.values(link[0] ?? {})[0] as string | null) ?? null })
  }

  if (!OPS.has(op)) return Response.json({ error: "Unknown operation." }, { status: 400 })
  const name = params.get("name")
  if (op === "table" && !(name && TABLE.test(name))) return Response.json({ error: "Pick a table from the list." }, { status: 400 })

  try {
    const rows = await querySnowflake("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG(?, ?) AS R", { binds: [op, name ?? null] })
    const value = Object.values(rows[0] ?? {})[0]
    return Response.json(typeof value === "string" ? JSON.parse(value) : value)
  } catch (e) {
    return Response.json({ error: `The partner engine didn't answer: ${String(e).slice(0, 300)}` }, { status: 503 })
  }
}

import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

// Research playground: read-only calls to the Horizon Iceberg REST catalogue as the partner service user.
// The partner PAT stays here on the server. It is never returned, and any response that echoes it is masked.
const TOKEN = process.env.PARTNER_PAT ?? ""
const HOST = process.env.HORIZON_HOST ?? ""
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,127}$/
const MASK = "••••"

type Step = { method: "GET"; url: string; headers: Record<string, string> }

function headersShown() {
  return { Authorization: `Bearer ${MASK}`, "X-Snowflake-Authorization-Token-Type": "PROGRAMMATIC_ACCESS_TOKEN" }
}

async function callCatalog(url: string) {
  const r = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${TOKEN}`, "X-Snowflake-Authorization-Token-Type": "PROGRAMMATIC_ACCESS_TOKEN", Accept: "application/json" },
    cache: "no-store",
  })
  const text = (await r.text()).split(TOKEN).join(MASK)
  let body: unknown = text
  try { body = JSON.parse(text) } catch { /* keep the text */ }
  return { status: r.status, body }
}

async function tokenStatus() {
  const rows = await querySnowflake(
    "SELECT TOKEN_NAME, DAYS, ISSUED_AT::VARCHAR AS ISSUED_AT, EXPIRES_AT::VARCHAR AS EXPIRES_AT, EXPIRES_AT < CURRENT_TIMESTAMP() AS EXPIRED FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS ORDER BY ISSUED_AT DESC LIMIT 1",
  )
  return rows[0] ?? null
}

export async function GET(req: Request) {
  const op = new URL(req.url).searchParams.get("op") ?? "status"
  if (op === "status") return Response.json({ token: await tokenStatus(), host: HOST })
  if (!TOKEN || !HOST) return Response.json({ error: "The research playground isn't connected to the catalogue yet." }, { status: 503 })

  const base = `https://${HOST}/polaris/api/catalog/v1`
  const configUrl = `${base}/config?warehouse=PHARMA_HOL`
  const config = await callCatalog(configUrl)
  if (op === "config") return Response.json({ step: { method: "GET", url: configUrl, headers: headersShown() } satisfies Step, ...config })

  // the catalogue's own prefix (from /config) addresses the namespaces, as in the Iceberg REST spec
  const prefix = (config.body as { overrides?: { prefix?: string } })?.overrides?.prefix
  const root = prefix ? `${base}/${encodeURIComponent(prefix)}` : base

  let url: string
  if (op === "namespaces") url = `${root}/namespaces`
  else if (op === "tables") url = `${root}/namespaces/RAW_DATA/tables`
  else if (op === "table") {
    const name = new URL(req.url).searchParams.get("name") ?? ""
    if (!NAME.test(name)) return Response.json({ error: "Pick a table from the list." }, { status: 400 })
    url = `${root}/namespaces/RAW_DATA/tables/${encodeURIComponent(name)}`
  } else return Response.json({ error: "Unknown operation." }, { status: 400 })

  const result = await callCatalog(url)
  if (result.status === 401) {
    return Response.json({
      step: { method: "GET", url, headers: headersShown() } satisfies Step,
      status: 401,
      body: "The catalogue refused the partner token from this service. PARTNER_SVC's network policy only accepts connections from the partner compute pool (PARTNER_POOL_INGRESS), so calls from the Lab Companion are rejected until that policy changes. If the token has expired, the facilitator issues a new one with share-demo/rotate_partner_pat.sh.",
    })
  }
  return Response.json({ step: { method: "GET", url, headers: headersShown() } satisfies Step, ...result })
}

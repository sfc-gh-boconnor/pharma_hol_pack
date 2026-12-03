import { partnerApis, partnerCatalog, partnerPyIceberg, partnerQuery, partnerStatus, type Who } from "@/lib/partner-engine"
import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

// The partner data page's only route. Operations are whitelisted; the engine enforces read-only SQL and masks tokens.
const TABLE = /^[A-Za-z][A-Za-z0-9_]{0,127}$/
const READ_ONLY = /^\s*(SELECT|WITH|SHOW|DESCRIBE|DESC|EXPLAIN)\b/i
const CATALOG_OPS = new Set(["config", "namespaces", "tables", "table"])
const PY_OPS = new Set(["namespaces", "tables", "schema", "scan"])

const who = (v: string | null | undefined): Who => (v === "b" ? "b" : "a")
const bad = (message: string) => Response.json({ error: message }, { status: 400 })
const unavailable = (e: unknown) => Response.json({ error: `The partner engine didn't answer: ${String(e).slice(0, 300)}` }, { status: 503 })

type Field = { name: string; type: unknown; required?: boolean; doc?: string }

// What the partner's catalogue says about each table it can see: metadata only, no rows read, no credentials returned.
async function catalogue(w: Who) {
  const list = await partnerCatalog(w, "tables", null)
  const names: string[] = (list?.body?.identifiers ?? []).map((i: { name: string }) => i.name).filter((n: string) => TABLE.test(n))
  const tables = await Promise.all(names.map(async (name) => {
    const r = await partnerCatalog(w, "table", name)
    const m = r?.body?.metadata ?? {}
    const config: Record<string, string> = r?.body?.config ?? {}
    const schema = (m.schemas ?? []).find((s: { "schema-id": number }) => s["schema-id"] === m["current-schema-id"]) ?? { fields: [] }
    const snap = (m.snapshots ?? []).find((s: { "snapshot-id": number }) => s["snapshot-id"] === m["current-snapshot-id"])
    const summary: Record<string, string> = snap?.summary ?? {}
    const spec = (m["partition-specs"] ?? []).find((s: { "spec-id": number }) => s["spec-id"] === m["default-spec-id"])
    return {
      name,
      description: (m.properties ?? {}).comment ?? null,
      status: r?.status ?? null,
      columns: (schema.fields as Field[]).map((f) => ({ name: f.name, type: typeof f.type === "string" ? f.type : "nested", required: Boolean(f.required), doc: f.doc ?? null })),
      format: m["format-version"] ?? null,
      partitioned: Boolean(spec?.fields?.length),
      lastUpdated: m["last-updated-ms"] ? new Date(Number(m["last-updated-ms"])).toISOString() : null,
      records: summary["total-records"] != null ? Number(summary["total-records"]) : null,
      files: summary["total-data-files"] != null ? Number(summary["total-data-files"]) : null,
      bytes: summary["total-files-size"] != null ? Number(summary["total-files-size"]) : null,
      scanPlanning: config["scan-planning-mode"] ?? "client",
      credentialsVended: Object.keys(config).some((k) => k.startsWith("s3.") || k.startsWith("adls.") || k.startsWith("gcs.")),
    }
  }))
  return { namespace: "RAW_DATA", tables }
}

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  const op = p.get("op") ?? "status"
  try {
    if (op === "status") return Response.json(await partnerStatus())
    // the partner's JupyterLab, recorded by INSTALL_PARTNER_SIDE (share-demo/sql/install_partner_side.sql)
    if (op === "notebook") {
      const [row] = await querySnowflake("SELECT MAX(VALUE) AS URL FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_NOTEBOOK_URL'")
      const url = String(row?.URL ?? "")
      return Response.json({ url: /^https:\/\/[a-z0-9.-]+$/.test(url) ? url : null })
    }
    if (op === "apis") return Response.json(await partnerApis(who(p.get("who"))))
    if (op === "catalog") {
      const cop = p.get("cop") ?? "tables"
      const name = p.get("name")
      if (!CATALOG_OPS.has(cop)) return bad("Unknown catalogue operation.")
      if (cop === "table" && !(name && TABLE.test(name))) return bad("Pick a table from the list.")
      return Response.json(await partnerCatalog(who(p.get("who")), cop, name))
    }
    if (op === "catalogue") return Response.json(await catalogue(who(p.get("who"))))
    return bad("Unknown operation.")
  } catch (e) {
    return unavailable(e)
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const w = who(body.who)
  try {
    if (body.kind === "sql") {
      const sql = String(body.sql ?? "").trim()
      if (!sql || sql.length > 4000 || !READ_ONLY.test(sql)) return bad("Spark SQL accepts SELECT, WITH, SHOW, DESCRIBE and EXPLAIN.")
      return Response.json(await partnerQuery(w, sql))
    }
    if (body.kind === "pyiceberg") {
      const op = String(body.op ?? "")
      const table = body.table ? String(body.table) : null
      if (!PY_OPS.has(op)) return bad("Unknown PyIceberg operation.")
      if (table && !/^[A-Za-z][A-Za-z0-9_]*[.][A-Za-z][A-Za-z0-9_]*$/.test(table)) return bad("Pick a table in the form RAW_DATA.DM.")
      const limit = Math.min(200, Math.max(1, Number(body.limit) || 10))
      const columns = body.columns ? String(body.columns).slice(0, 300) : null
      const filter = body.filter ? String(body.filter).slice(0, 300) : null
      return Response.json(await partnerPyIceberg(w, op, table, columns, limit, filter))
    }
    return bad("Unknown request.")
  } catch (e) {
    return unavailable(e)
  }
}

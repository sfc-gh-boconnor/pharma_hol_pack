"use client"

// The partner engine pieces shared by the Partner data page and the External sharing demo.
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export type Who = "a" | "b"
export type Api = { api: string; description: string; measure: string; breakdowns: string[] }
type Identity = { catalogue: string; role: string; service_user: string; token: string }
export type Status = {
  state: string
  spark_version?: string
  mode?: string
  app_id?: string
  uptime_s?: number
  driver_memory?: string
  iceberg_runtime?: string
  default_parallelism?: number
  active_jobs?: number
  settings?: Record<string, string>
  catalog: { uri: string; token_endpoint: string; warehouse: string; role_scope: string }
  identities: Identity[]
  queries: { run: number; failed: number }
  history: { at: string; engine: string; sql: string; rows: number | null; seconds: number }[]
}
type Step = { method: string; url: string; headers?: Record<string, string>; form?: Record<string, string> }
export type Call = { auth?: { step: Step; status: number; body: unknown }; step?: Step; status?: number; body?: unknown; error?: string }
export type Table = { columns: string[]; rows: unknown[][]; error?: string; seconds?: number; engine?: string }

export const PARTNERS: { id: Who; label: string; role: string; user: string }[] = [
  { id: "a", label: "Partner A: analytics", role: "PARTNER_READER", user: "PARTNER_SVC" },
  { id: "b", label: "Partner B: research collaborator", role: "PARTNER_COLLAB", user: "PARTNER_COLLAB_SVC" },
]

export const NOT_INSTALLED = "The partner engine isn't installed in this account. Install it with setup/provision_account.sh --with-partner-side, then come back."

export function describe(s: Step) {
  const head = `${s.method} ${s.url}`
  const headers = Object.entries(s.headers ?? {}).map(([k, v]) => `${k}: ${v}`)
  const form = s.form ? Object.entries(s.form).map(([k, v]) => `${k}=${v}`).join("&") : ""
  return [head, ...headers, form && `\n${form}`].filter(Boolean).join("\n")
}

export async function partnerGet(params: Record<string, string>) {
  const r = await fetch("/api/partner?" + new URLSearchParams(params))
  const j = await r.json()
  if (!r.ok || j.error) throw new Error(j.error ?? "The partner engine didn't answer")
  return j
}

export async function partnerPost(body: Record<string, unknown>): Promise<Table> {
  const r = await fetch("/api/partner", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const j = await r.json()
  if (!r.ok || j.error) return { columns: [], rows: [], error: j.error ?? "The partner engine didn't answer" }
  return { columns: j.columns ?? [], rows: j.rows ?? [], engine: j.engine, seconds: j.seconds }
}

export const usePartnerStatus = () =>
  useQuery<Status>({ queryKey: ["partner", "status"], queryFn: () => partnerGet({ op: "status" }), refetchInterval: 15000 })
export const usePartnerApis = (who: Who) =>
  useQuery<Api[]>({ queryKey: ["partner", "apis", who], queryFn: () => partnerGet({ op: "apis", who }) })
export const usePartnerTables = (who: Who) =>
  useQuery<{ body?: { identifiers?: { name: string }[] } }>({ queryKey: ["partner", "tables", who], queryFn: () => partnerGet({ op: "catalog", cop: "tables", who }) })

function engineError(message: string) {
  return /does not exist|not authorized|Unknown function/i.test(message) ? NOT_INSTALLED : message
}

export function PartnerSwitch({ who, onChange }: { who: Who; onChange: (w: Who) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Choose the partner">
      {PARTNERS.map((p) => (
        <Button key={p.id} role="tab" aria-selected={who === p.id} variant={who === p.id ? "default" : "outline"} onClick={() => onChange(p.id)}>
          {p.label} <span className="ml-2 font-mono text-xs opacity-80">{p.role}</span>
        </Button>
      ))}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-medium">{value}</p>
    </div>
  )
}

export function ResultTable({ t }: { t: Table | null }) {
  if (!t) return null
  if (t.error) return <p className="text-sm text-destructive">{engineError(t.error)}</p>
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {t.rows.length} rows{t.engine ? ` from ${t.engine}` : ""}
        {t.seconds != null ? ` in ${t.seconds.toFixed(1)}s` : ""}
      </p>
      <div className="max-h-80 overflow-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted">
            <tr>{t.columns.map((c) => <th key={c} className="px-2 py-1.5 text-left font-medium">{c}</th>)}</tr>
          </thead>
          <tbody>
            {t.rows.map((row, i) => (
              <tr key={i} className="border-t">
                {row.map((v, j) => <td key={j} className="px-2 py-1 align-top">{v === null ? <span className="text-muted-foreground">NULL</span> : String(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** The three parts of a catalogue call: the token swap, the call and the response. */
export function CallResult({ r }: { r: Call }) {
  if (r.error) return <p className="text-sm text-destructive">{engineError(r.error)}</p>
  return (
    <div className="space-y-2">
      {r.auth && (
        <>
          <div className="text-xs font-semibold text-muted-foreground">1. Exchange the partner token for an access token (HTTP {r.auth.status})</div>
          <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{describe(r.auth.step)}</pre>
        </>
      )}
      {r.step && (
        <>
          <div className="text-xs font-semibold text-muted-foreground">2. The call, with the access token</div>
          <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{describe(r.step)}</pre>
        </>
      )}
      <div className="text-xs font-semibold text-muted-foreground">3. What the catalogue returned</div>
      <pre className="max-h-96 overflow-auto rounded bg-muted p-2 text-xs">{`HTTP ${r.status ?? "?"}\n${typeof r.body === "string" ? r.body : JSON.stringify(r.body, null, 2)}`}</pre>
    </div>
  )
}

export function EngineCard({ who, title = "The Spark engine", description }: { who: Who; title?: string; description?: React.ReactNode }) {
  const status = usePartnerStatus()
  const identity = status.data?.identities.find((i) => i.catalogue === (who === "b" ? "partner_b" : "pharma"))
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {description ?? "A real Spark session, standing in for the partner's own engine. It reads the Iceberg tables through Snowflake Horizon Catalog's Iceberg REST API with the partner's token, which never leaves the engine and is never shown here in full."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {status.isPending ? <Skeleton className="h-24" /> : status.isError ? <p className="text-destructive">{engineError(status.error.message)}</p> : status.data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Session" value={<Badge variant={status.data.state === "running" ? "success" : "outline"}>{status.data.state}</Badge>} />
              <Stat label="Spark" value={status.data.spark_version ?? "-"} />
              <Stat label="Mode" value={status.data.mode ?? "-"} />
              <Stat label="Queries run" value={`${status.data.queries.run} (${status.data.queries.failed} failed)`} />
            </div>
            <p className="text-xs text-muted-foreground">
              Spark starts on the first query and takes about a minute. The partner is connected as <code>{identity?.service_user ?? "-"}</code>, role <code>{identity?.role ?? "-"}</code>,
              token <code>{identity?.token ?? "-"}</code>.
            </p>
            <div className="rounded-md bg-muted/50 p-3 font-mono text-xs leading-relaxed">
              <div>Catalogue: Snowflake Horizon Catalog (Iceberg REST API)</div>
              <div>1. Swap the partner token at {status.data.catalog.token_endpoint}</div>
              <div>2. Ask the catalogue for each table at {status.data.catalog.uri}/v1/{status.data.catalog.warehouse}/namespaces/RAW_DATA/tables/&lt;name&gt;</div>
              <div>3. Spark reads the Iceberg files for the tables the role can see, and applies the policies the catalogue returns</div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

const OPERATIONS = [
  { op: "config", name: "", label: "1. Check the catalogue", note: "Asks the catalogue for its settings. The prefix it returns addresses everything else." },
  { op: "namespaces", name: "", label: "2. List namespaces", note: "The namespaces this partner can see: RAW_DATA holds the research tables." },
  { op: "tables", name: "", label: "3. List tables in RAW_DATA", note: "The Iceberg tables this partner's role can read." },
  { op: "table", name: "DM", label: "4. Read DM metadata", note: "Schema and metadata location. The birth date is in the schema; the values are masked for the partner." },
  { op: "table", name: "BIOSAMPLE", label: "5. Read BIOSAMPLE metadata", note: "Consent-filtered rows for external sharing; other rows are hidden by the row access policy." },
]

export function CatalogCalls({ who }: { who: Who }) {
  const qc = useQueryClient()
  const [calls, setCalls] = React.useState<Record<string, Call>>({})
  const [calling, setCalling] = React.useState<string | null>(null)
  async function callCatalog(op: string, name: string) {
    const key = `${who}:${op}:${name}`
    setCalling(key)
    try {
      const j = await partnerGet({ op: "catalog", cop: op, who, ...(name ? { name } : {}) })
      setCalls((prev) => ({ ...prev, [key]: j }))
    } catch (e) {
      setCalls((prev) => ({ ...prev, [key]: { error: e instanceof Error ? e.message : String(e) } }))
    }
    setCalling(null)
    qc.invalidateQueries({ queryKey: ["partner", "status"] })
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Make the calls a partner&apos;s engine makes</CardTitle>
        <CardDescription>
          The Iceberg REST calls behind every query, for the chosen partner. Each call is read only. The request shows the token as dots; the response is exactly what the catalogue returned.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {OPERATIONS.map((o) => {
          const key = `${who}:${o.op}:${o.name}`
          const r = calls[key]
          return (
            <div key={key} className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{o.label}</div>
                  <div className="text-sm text-muted-foreground">{o.note}</div>
                </div>
                <Button size="sm" onClick={() => callCatalog(o.op, o.name)} disabled={calling !== null}>{calling === key ? "Calling..." : "Call"}</Button>
              </div>
              {r && <CallResult r={r} />}
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}

export function ApisTable({ who }: { who: Who }) {
  const apis = usePartnerApis(who)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Approved APIs for this partner</CardTitle>
        <CardDescription>The research questions approved for this partner&apos;s role. The breakdowns are the only ones the API allows.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm">
        {apis.isPending ? <Skeleton className="h-32" /> : apis.isError ? <p className="text-destructive">{engineError(apis.error.message)}</p> : (
          <table className="w-full">
            <thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">API</th><th>What it answers</th><th>Breakdowns allowed</th></tr></thead>
            <tbody>
              {(apis.data ?? []).map((a) => (
                <tr key={a.api} className="border-t align-top">
                  <td className="py-2 pr-3 font-mono text-xs">{a.api}</td>
                  <td className="pr-3">{a.description}</td>
                  <td className="text-muted-foreground">{a.breakdowns.join(", ") || "none"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  )
}

export const EXAMPLES: { title: string; sql: string }[] = [
  { title: "Subjects by study and arm", sql: "SELECT STUDY_ID, ARM, COUNT(*) AS SUBJECTS FROM RAW_DATA.DM GROUP BY STUDY_ID, ARM ORDER BY STUDY_ID, ARM" },
  { title: "Adverse events by severity", sql: "SELECT AESEV, COUNT(*) AS EVENTS FROM RAW_DATA.AE GROUP BY AESEV ORDER BY EVENTS DESC" },
  { title: "Birth date as the partner sees it", sql: "SELECT USUBJID, SEX, BIRTH_DATE FROM RAW_DATA.DM ORDER BY USUBJID LIMIT 5" },
  { title: "Biosamples: only externally consented rows", sql: "SELECT COUNT(*) AS VISIBLE_SAMPLES, SUM(CASE WHEN CONSENT_EXTERNAL_SHARING THEN 1 ELSE 0 END) AS CONSENTED FROM RAW_DATA.BIOSAMPLE" },
  { title: "Mean ALT by arm and visit", sql: "SELECT d.ARM, l.VISIT, ROUND(AVG(l.LBSTRESN), 1) AS MEAN_ALT FROM RAW_DATA.LB l JOIN RAW_DATA.DM d ON d.USUBJID = l.USUBJID WHERE l.LBTESTCD = 'ALT' GROUP BY d.ARM, l.VISIT ORDER BY d.ARM, l.VISIT" },
]

export function SparkQuery({ who, initialSql = EXAMPLES[0].sql, title = "Query the tables in Spark" }: { who: Who; initialSql?: string; title?: string }) {
  const qc = useQueryClient()
  const [sql, setSql] = React.useState(initialSql)
  const [result, setResult] = React.useState<Table | null>(null)
  const [running, setRunning] = React.useState(false)
  async function run(text: string) {
    setRunning(true)
    setResult(await partnerPost({ kind: "sql", who, sql: text }))
    setRunning(false)
    qc.invalidateQueries({ queryKey: ["partner", "status"] })
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>Read-only Spark SQL against the partner&apos;s catalogue. Choose an example, or write your own.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <select className="rounded-md border bg-background px-2 py-1.5" aria-label="Example" value="" onChange={(e) => { const ex = EXAMPLES[Number(e.target.value)]; if (ex) setSql(ex.sql) }}>
            <option value="">Examples</option>
            {EXAMPLES.map((e, i) => <option key={e.title} value={i}>{e.title}</option>)}
          </select>
          <Button onClick={() => run(sql)} disabled={running}>{running ? "Running in Spark..." : "Run in Spark"}</Button>
          <Button variant="outline" onClick={() => run("EXPLAIN " + sql)} disabled={running}>Show the Spark plan</Button>
        </div>
        <textarea className="h-28 w-full rounded-md border bg-background p-2 font-mono text-xs" value={sql} onChange={(e) => setSql(e.target.value)} aria-label="Spark SQL" />
        <ResultTable t={result} />
      </CardContent>
    </Card>
  )
}

export function PyIcebergPanel({ who, initialTable = "RAW_DATA.DM" }: { who: Who; initialTable?: string }) {
  const qc = useQueryClient()
  const tables = usePartnerTables(who)
  const [py, setPy] = React.useState({ op: "scan", table: initialTable, columns: "", filter: "", limit: 10 })
  const [result, setResult] = React.useState<Table | null>(null)
  const tableNames = (tables.data?.body?.identifiers ?? []).map((i) => `RAW_DATA.${i.name}`)
  async function run(op: string, table: string) {
    setResult(await partnerPost({ kind: "pyiceberg", who, op, table: table || null, columns: py.columns || null, filter: py.filter || null, limit: py.limit }))
    qc.invalidateQueries({ queryKey: ["partner", "status"] })
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>The same tables through PyIceberg</CardTitle>
        <CardDescription>PyIceberg reads the table&apos;s files directly, without SQL. For tables with policies the catalogue vends no storage credentials and requires server-side scan planning, so a direct file read is refused.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-2">
          {tables.isPending ? <Skeleton className="h-8 w-64" /> : tableNames.length ? tableNames.map((t) => (
            <Button key={t} variant="outline" size="sm" onClick={() => { setPy({ ...py, op: "schema", table: t }); run("schema", t) }}>{t}</Button>
          )) : <p className="text-muted-foreground">No tables are visible to this role.</p>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1"><span className="text-xs text-muted-foreground">Operation</span>
            <select className="block rounded-md border bg-background px-2 py-1.5" value={py.op} onChange={(e) => setPy({ ...py, op: e.target.value })}>
              <option value="namespaces">List namespaces</option><option value="tables">List tables</option><option value="schema">Describe a table</option><option value="scan">Read rows</option>
            </select>
          </label>
          <label className="space-y-1"><span className="text-xs text-muted-foreground">Table</span>
            <input className="block w-48 rounded-md border bg-background px-2 py-1.5" value={py.table} onChange={(e) => setPy({ ...py, table: e.target.value })} />
          </label>
          <label className="space-y-1"><span className="text-xs text-muted-foreground">Columns</span>
            <input className="block w-40 rounded-md border bg-background px-2 py-1.5" value={py.columns} placeholder="all" onChange={(e) => setPy({ ...py, columns: e.target.value })} />
          </label>
          <label className="space-y-1"><span className="text-xs text-muted-foreground">Filter</span>
            <input className="block w-48 rounded-md border bg-background px-2 py-1.5" value={py.filter} placeholder="AESEV = 'SEVERE'" onChange={(e) => setPy({ ...py, filter: e.target.value })} />
          </label>
          <Button onClick={() => run(py.op, py.table)}>Run with PyIceberg</Button>
        </div>
        <ResultTable t={result} />
      </CardContent>
    </Card>
  )
}

export function EngineHistory() {
  const status = usePartnerStatus()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent engine queries</CardTitle>
        <CardDescription>Every query the engine has run, newest first. These are the reads a partner&apos;s own engine would make.</CardDescription>
      </CardHeader>
      <CardContent className={cn("text-sm", !status.data?.history.length && "text-muted-foreground")}>
        {status.data?.history.length ? (
          <table className="w-full">
            <thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Time</th><th>Engine</th><th>Query</th><th>Rows</th><th>Seconds</th></tr></thead>
            <tbody>
              {status.data.history.map((h, i) => (
                <tr key={i} className="border-t align-top">
                  <td className="py-1 pr-3 whitespace-nowrap">{h.at}</td>
                  <td className="pr-3">{h.engine}</td>
                  <td className="pr-3 font-mono text-xs">{h.sql}</td>
                  <td>{h.rows ?? ""}</td>
                  <td>{h.seconds}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : "No queries yet. Run one above."}
      </CardContent>
    </Card>
  )
}

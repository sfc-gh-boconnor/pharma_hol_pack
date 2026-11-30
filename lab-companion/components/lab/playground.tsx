"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

type Status = { consoleUrl?: string | null; token: { TOKEN_NAME: string; DAYS: number; ISSUED_AT: string; EXPIRES_AT: string; EXPIRED: boolean } | null; host: string }
type Step = { method: string; url: string; headers?: Record<string, string>; form?: Record<string, string> }
type Result = { auth?: { step: Step; status: number; body: unknown }; step?: Step; status?: number; body?: unknown; error?: string }

function describe(s: Step) {
  const head = `${s.method} ${s.url}`
  const headers = Object.entries(s.headers ?? {}).map(([k, v]) => `${k}: ${v}`)
  const form = s.form ? Object.entries(s.form).map(([k, v]) => `${k}=${v}`).join("&") : ""
  return [head, ...headers, form && `\n${form}`].filter(Boolean).join("\n")
}

const OPERATIONS = [
  { op: "config", label: "1. Check the catalogue", query: "", note: "Asks the catalogue for its settings. The prefix it returns addresses everything else." },
  { op: "namespaces", label: "2. List namespaces", query: "", note: "The namespaces the partner can see: RAW_DATA holds the research tables." },
  { op: "tables", label: "3. List tables in RAW_DATA", query: "", note: "The Iceberg tables the partner's role can read." },
  { op: "table", label: "4. Read DM metadata", query: "name=DM", note: "Schema and metadata location. The birth date is still in the schema; the values are masked." },
  { op: "table", label: "5. Read BIOSAMPLE metadata", query: "name=BIOSAMPLE", note: "Consent-filtered rows for external sharing; other rows are hidden by the row access policy." },
]

export function Playground() {
  const [status, setStatus] = React.useState<Status | null>(null)
  const [running, setRunning] = React.useState<string | null>(null)
  const [results, setResults] = React.useState<Record<string, Result>>({})

  React.useEffect(() => {
    fetch("/api/playground?op=status").then((r) => r.json()).then(setStatus).catch(() => setStatus({ token: null, host: "" }))
  }, [])

  async function run(op: string, query: string) {
    const key = `${op}${query}`
    setRunning(key)
    const r = await fetch(`/api/playground?op=${op}${query ? `&${query}` : ""}`).then((x) => x.json()).catch((e) => ({ error: String(e) }))
    setResults((prev) => ({ ...prev, [key]: r }))
    setRunning(null)
  }

  const token = status?.token
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>The partner's connection</CardTitle>
          <CardDescription>
            A partner uses the catalogue address below with a token. The partner's engine, inside the partner's compute pool, makes these calls, so the token never leaves it and never appears here.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div><span className="font-semibold">Catalogue: </span><code>https://{status?.host || "…"}/polaris/api/catalog</code></div>
          <div><span className="font-semibold">Warehouse: </span><code>PHARMA_HOL</code>, namespace <code>RAW_DATA</code></div>
          <div><span className="font-semibold">Partner role: </span><code>PARTNER_READER</code> (the service user <code>PARTNER_SVC</code>)</div>
          <div>
            <span className="font-semibold">Token: </span>
            {!status ? "checking…" : !token ? "not issued yet: the facilitator runs share-demo/rotate_partner_pat.sh" :
              token.EXPIRED ? `expired on ${token.EXPIRES_AT}: the facilitator issues a new one` :
              `valid until ${token.EXPIRES_AT} (${token.DAYS} days from ${token.ISSUED_AT})`}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>The partner console</CardTitle>
          <CardDescription>
            The partner's own workbench: it lists the shared catalogue and runs Spark or PyIceberg against the same tables, using the partner's role and token, not yours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {status?.consoleUrl ? (
            <Button asChild size="sm"><a href={status.consoleUrl} target="_blank" rel="noreferrer">Open the partner console</a></Button>
          ) : (
            <p className="text-sm text-muted-foreground">{status ? "The partner console isn't running in this account." : "checking…"}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Make the calls</CardTitle>
          <CardDescription>Each call is read only. The request shows the token as dots; the response is exactly what the catalogue returned.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {OPERATIONS.map((o) => {
            const key = `${o.op}${o.query}`
            const r = results[key]
            return (
              <div key={key} className="space-y-2 rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{o.label}</div>
                    <div className="text-sm text-muted-foreground">{o.note}</div>
                  </div>
                  <Button size="sm" onClick={() => run(o.op, o.query)} disabled={running !== null}>
                    {running === key ? "Calling…" : "Call"}
                  </Button>
                </div>
                {r && (
                  <div className="space-y-2">
                    {r.error ? (
                      <p className="text-sm text-destructive">{r.error}</p>
                    ) : (
                      <>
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
                        <pre className="max-h-96 overflow-auto rounded bg-muted p-2 text-xs">
                          {`HTTP ${r.status ?? "?"}\n${typeof r.body === "string" ? r.body : JSON.stringify(r.body, null, 2)}`}
                        </pre>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}

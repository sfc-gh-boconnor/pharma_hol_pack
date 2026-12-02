"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Play } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { CallResult, ResultTable, partnerGet, partnerPost, usePartnerApis, type Api, type Call, type Table, type Who } from "@/components/lab/partner-shared"
import { engineTable, useDemoRequest } from "@/components/demo/demo-state"
import { NotOnboarded, useTableAccess } from "@/components/demo/access-levels"

// Each measure as Spark SQL over the research tables, and where each breakdown lives. Groups under five are left out,
// the same minimum the request rules use.
const MEASURES: Record<string, { from: string; value: string; table: string }> = {
  subjects: { from: "RAW_DATA.DM d", value: "COUNT(DISTINCT d.USUBJID) AS SUBJECTS", table: "DM" },
  ae_events: { from: "RAW_DATA.AE a JOIN RAW_DATA.DM d ON d.USUBJID = a.USUBJID", value: "COUNT(*) AS EVENTS", table: "AE" },
  ae_subjects: { from: "RAW_DATA.AE a JOIN RAW_DATA.DM d ON d.USUBJID = a.USUBJID", value: "COUNT(DISTINCT a.USUBJID) AS SUBJECTS", table: "AE" },
  mean_alt: { from: "RAW_DATA.LB l JOIN RAW_DATA.DM d ON d.USUBJID = l.USUBJID WHERE l.LBTESTCD = 'ALT'", value: "ROUND(AVG(l.LBSTRESN), 1) AS MEAN_ALT, COUNT(DISTINCT l.USUBJID) AS SUBJECTS", table: "LB" },
  consented_samples: { from: "RAW_DATA.BIOSAMPLE b JOIN RAW_DATA.DM d ON d.USUBJID = b.USUBJID", value: "COUNT(*) AS SAMPLES", table: "BIOSAMPLE" },
}
const COLUMN: Record<string, string> = { STUDY_ID: "d.STUDY_ID", ARM: "d.ARM", SEX: "d.SEX", SITE_ID: "d.SITE_ID", AESEV: "a.AESEV", VISIT: "l.VISIT" }
const FITS: Record<string, string[]> = { AESEV: ["ae_events", "ae_subjects"], VISIT: ["mean_alt"] }
const MIN_GROUP = 5

function breakdownsFor(api: Api) {
  return api.breakdowns.filter((b) => COLUMN[b] && (!FITS[b] || FITS[b].includes(api.measure)))
}

export function apiSql(api: Api, breakdown: string) {
  const m = MEASURES[api.measure]
  const col = COLUMN[breakdown]
  // every measure joins DM, so the group size is always its subjects
  return `SELECT ${col} AS ${breakdown}, ${m.value} FROM ${m.from} GROUP BY ${col} HAVING COUNT(DISTINCT d.USUBJID) >= ${MIN_GROUP} ORDER BY ${col}`
}

type Run = { call?: Call; result?: Table; sql?: string; busy?: boolean }

function ApiRow({ api, who }: { api: Api; who: Who }) {
  const qc = useQueryClient()
  const options = breakdownsFor(api)
  const [breakdown, setBreakdown] = React.useState(options[0] ?? "")
  const [run, setRun] = React.useState<Run>({})
  const runnable = Boolean(MEASURES[api.measure] && breakdown)
  async function go() {
    const m = MEASURES[api.measure]
    const sql = apiSql(api, breakdown)
    setRun({ busy: true, sql })
    // the catalogue call Spark makes first for the measure's table, then the query itself
    let call: Call
    try {
      call = await partnerGet({ op: "catalog", cop: "table", name: m.table, who })
    } catch (e) {
      call = { error: e instanceof Error ? e.message : String(e) }
    }
    const result = await partnerPost({ kind: "sql", who, sql })
    setRun({ call, result, sql })
    qc.invalidateQueries({ queryKey: ["partner", "status"] })
  }
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono text-xs font-semibold">{api.api}</div>
          <div className="text-muted-foreground">{api.description}</div>
        </div>
        {runnable ? (
          <div className="flex items-center gap-2">
            <select className="rounded-md border bg-background px-2 py-1.5" aria-label="Breakdown" value={breakdown} onChange={(e) => setBreakdown(e.target.value)}>
              {options.map((b) => <option key={b} value={b}>by {b}</option>)}
            </select>
            <Button size="sm" onClick={go} disabled={run.busy}><Play className="size-4" /> {run.busy ? "Running..." : "Run"}</Button>
          </div>
        ) : <span className="text-xs text-muted-foreground">Answered through a request only</span>}
      </div>
      {run.sql && <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{run.sql}</pre>}
      {run.call && <CallResult r={run.call} />}
      {run.result && <><div className="text-xs font-semibold text-muted-foreground">4. The result, from the partner&apos;s Spark</div><ResultTable t={run.result} /></>}
    </div>
  )
}

/** Use: the approved APIs for the chosen partner, each run as the partner's engine would run it. */
export function ApiRun({ who }: { who: Who }) {
  const apis = usePartnerApis(who)
  const demo = useDemoRequest()
  const access = useTableAccess(who)
  const [answer, setAnswer] = React.useState<Table | null>(null)
  const [busy, setBusy] = React.useState(false)
  const table = demo && demo.who === who && demo.status === "APPROVED" && demo.table ? demo.table : null
  async function readAnswer() {
    if (!table) return
    setBusy(true)
    setAnswer(await partnerPost({ kind: "sql", who, sql: `SELECT * FROM ${engineTable(table)} LIMIT 50` }))
    setBusy(false)
  }
  return (
    <div className="space-y-3">
      {table && (
        <div className="space-y-2 rounded-md border border-primary/40 p-3 text-sm">
          <p><span className="font-semibold">Your approved request:</span> <code>{table}</code></p>
          <Button size="sm" variant="outline" onClick={readAnswer} disabled={busy}>{busy ? "Reading..." : "Read it"}</Button>
          <ResultTable t={answer} />
        </div>
      )}
      {!access.ready || apis.isPending ? <Skeleton className="h-40" /> : !access.granted ? <NotOnboarded what="its APIs, which read the research tables, can't run yet" /> : apis.isError ? <p className="text-sm text-destructive">{apis.error.message}</p> : (apis.data ?? []).map((a) => <ApiRow key={`${who}:${a.api}`} api={a} who={who} />)}
    </div>
  )
}

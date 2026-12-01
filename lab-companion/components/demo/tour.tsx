"use client"

import * as React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, ExternalLink, FlaskConical, RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"
import { AccessFlow } from "@/components/demo/access-flow"
import { SecondPartner } from "@/components/demo/second-partner"

type Row = Record<string, unknown>
type Stop = { id: string; title: string; headline: string; soWhat: string; modules: string[]; custom?: "flow" | "partner" }
const STOPS: Stop[] = [
  { id: "estate", title: "The research estate", headline: "One trusted view of the research estate", soWhat: "Studies, participants, laboratory results, safety events and biosamples are discoverable as one governed data product.", modules: ["C0", "GOV1"] },
  { id: "engines", title: "One copy, many engines", headline: "The same Iceberg data serves familiar tools", soWhat: "Snowflake, Spark and an external Iceberg client can work from the same research tables rather than making a duplicate export.", modules: ["GOV2", "DE1"] },
  { id: "privacy", title: "Privacy holds outside Snowflake", headline: "The partner sees only what it is allowed to see", soWhat: "Masking hides birth dates and consent filtering limits biosamples before the external engine receives data.", modules: ["GOV1", "DE1"] },
  { id: "how-access", title: "How access works", headline: "A token carries one role, and the role decides what a partner sees", soWhat: "Each partner gets a service user and an expiring token tied to one role. Grants to that role choose the tables; policies on the tables decide the rows and columns, whichever engine reads them.", modules: ["GOV2", "DE2"], custom: "flow" },
  { id: "second-partner", title: "Add a second partner", headline: "Onboard a research collaborator in one grant", soWhat: "Partner B already has a token and a role, but no tables. Grant it access, and the same masking policy shows it the birth year where partner A sees nothing. Reset to default takes the access away again.", modules: ["GOV1", "GOV2"], custom: "partner" },
  { id: "access", title: "Who read what", headline: "Every read of the research tables is on record", soWhat: "Access history shows which user read which Iceberg table, whether it came through Snowflake SQL or an outside engine, and which policies applied. Run a query in the partner console, then refresh: a new read usually appears within two to three minutes.", modules: ["GOV1", "GOV2"] },
  { id: "onboarding", title: "Partner onboarding", headline: "Onboard a partner in four steps, with a token that expires when you choose", soWhat: "Choose the tables, which become the role's grants. Create a service user with no Snowflake login. Issue a token tied to that role, with the lifetime you set. Send the access pack and the token separately. Here, a CRO for one study got three tables and a 30-day token.", modules: ["GOV2", "DE2"] },
  { id: "next-steps", title: "The path forward", headline: "Extend the research data product across Novara", soWhat: "Start with clinical research and biosamples, then connect the open engines and identity controls required by each partner.", modules: ["DA1"] },
]

function useStop(stop: string, enabled = true) {
  return useQuery<Record<string, Row[]>>({ queryKey: ["demo", stop], enabled, queryFn: async () => {
    const r = await fetch(`/api/demo/${stop}`); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j
  }})
}
function Result({ data }: { data: Record<string, Row[]> }) {
  return <div className="space-y-4">{Object.entries(data).map(([name, rows]) => <div key={name} className="overflow-x-auto rounded-lg border"><div className="border-b bg-muted px-3 py-2 text-xs font-semibold uppercase tracking-wide">{name}</div><table className="w-full text-sm"><thead><tr>{Object.keys(rows[0] ?? {}).map((c) => <th key={c} className="border-b px-3 py-2 text-left font-medium">{c}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{Object.values(row).map((v, j) => <td key={j} className="border-b px-3 py-2">{String(v ?? "")}</td>)}</tr>)}</tbody></table></div>)}</div>
}
function AccessToolbar({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  const c = useQuery<{ consoleUrl?: string | null }>({ queryKey: ["demo", "console-url"], queryFn: async () => (await fetch("/api/playground?op=status")).json() })
  return (
    <div className="flex flex-wrap items-center gap-2">
      {c.data?.consoleUrl ? (
        <Button asChild variant="outline"><a href={c.data.consoleUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open the partner console</a></Button>
      ) : (
        <span className="text-sm text-muted-foreground">{c.isPending ? "Finding the partner console..." : "The partner console isn't running in this account."}</span>
      )}
      <Button variant="outline" onClick={onRefresh} disabled={refreshing}><RefreshCw className={cn("size-4", refreshing && "animate-spin")} /> {refreshing ? "Refreshing..." : "Refresh"}</Button>
      <span className="text-xs text-muted-foreground">New reads usually take two to three minutes to appear.</span>
    </div>
  )
}
export function Tour({ initialStop }: { initialTour?: string; initialStop?: string }) {
  const start = Math.max(0, STOPS.findIndex((s) => s.id === initialStop))
  const [i, setI] = React.useState(start < 0 ? 0 : start)
  const stop = STOPS[i]; const q = useStop(`research-${stop.id}`, !stop.custom)
  const qc = useQueryClient()
  const [refreshing, setRefreshing] = React.useState(false)
  async function refreshAccess() {
    setRefreshing(true)
    try {
      const r = await fetch("/api/demo/research-access?refresh=1"); const j = await r.json()
      if (r.ok) qc.setQueryData(["demo", "research-access"], j)
    } finally {
      setRefreshing(false)
    }
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-2"><Button><FlaskConical className="size-4" /> Research data sharing</Button><div className="ml-auto flex gap-1">{STOPS.map((s, n) => <button key={s.id} onClick={() => setI(n)} aria-label={s.title} className={cn("h-2.5 rounded-full", n === i ? "w-6 bg-primary" : "w-2.5 bg-muted-foreground/30")} />)}</div></div>
    <Card><CardContent className="space-y-4 p-5 sm:p-6"><p className="text-xs font-medium uppercase tracking-wider text-primary">Research data sharing · {i + 1} of {STOPS.length} · {stop.title}</p><h2 className="text-xl font-semibold sm:text-2xl">{stop.headline}</h2><p className="max-w-3xl text-sm text-muted-foreground">{stop.soWhat}</p>{stop.id === "access" && <AccessToolbar onRefresh={refreshAccess} refreshing={refreshing} />}{stop.custom === "flow" ? <AccessFlow /> : stop.custom === "partner" ? <SecondPartner /> : q.isPending ? <Skeleton className="h-[300px]" /> : q.isError ? <EmptyState variant="error" title="Couldn't load this stop" description={q.error.message} /> : <Result data={q.data} />}<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><div className="flex gap-1.5 text-xs text-muted-foreground">How it's built: {stop.modules.map((m) => <Link key={m} href={`/module/${m}`}><Badge variant="outline">{m}</Badge></Link>)}</div><div className="flex gap-2"><Button variant="outline" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}><ArrowLeft className="size-4" /> Back</Button><Button onClick={() => setI(Math.min(STOPS.length - 1, i + 1))} disabled={i === STOPS.length - 1}>Next <ArrowRight className="size-4" /></Button></div></div></CardContent></Card><p className="text-xs text-muted-foreground">All data is synthetic. The executive view runs from PHARMA_DEMO and does not change attendee lab work; the Add a second partner stop changes only partner B's grants, and Reset to default puts them back.</p>
  </div>
}

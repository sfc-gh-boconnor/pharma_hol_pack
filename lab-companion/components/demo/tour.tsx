"use client"

import * as React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, ExternalLink, Play, RefreshCw, RotateCcw, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"
import { TOURS } from "@/lib/demo-tours"
import { STOP_ALIASES } from "@/lib/demo-stops"
import { AccessFlow } from "@/components/demo/access-flow"
import { SecondPartner } from "@/components/demo/second-partner"
import { RequestStage } from "@/components/demo/request-stage"
import { ApiRun } from "@/components/demo/api-run"
import { EngineStage } from "@/components/demo/engine-stage"
import { AccessLevels } from "@/components/demo/access-levels"
import { PartnerCatalogue } from "@/components/lab/partner-catalogue"
import { postRequest, saveDemoRequest, useDemoRequest } from "@/components/demo/demo-state"
import { PartnerSwitch, ResultTable, partnerPost, type Table, type Who } from "@/components/lab/partner-shared"

type Row = Record<string, unknown>
type Custom = "flow" | "partner" | "request" | "use" | "engine" | "discover"
type Stop = { id: string; stage: string; title: string; headline: string; soWhat: string; modules: string[]; custom?: Custom; security?: string[]; perPartner?: boolean }

export const STAGES = ["Share", "Onboard", "Discover", "Request", "Use", "Engine", "Observe", "Close"] as const

// The security lines name only controls that exist in this account: see share-demo/sql and setup/03*.sql.
const STOPS: Stop[] = [
  {
    id: "estate", stage: "Share", title: "What we are sharing", headline: "One governed research estate, published once",
    soWhat: "Studies, participants, laboratory results, safety events and biosamples, as Snowflake-managed Iceberg tables. Below is what is shared for each study: subjects, sites, safety events by severity, and which biosamples partners may receive.",
    modules: ["C0", "GOV1"],
    security: ["The data is published once as Snowflake-managed Iceberg tables. Nothing is copied or exported to a partner.", "Masking and row access policies sit on the tables themselves, so they travel with every read."],
  },
  {
    id: "onboarding", stage: "Onboard", title: "Onboard a partner, step by step", headline: "Onboard a partner in four steps, with a token that expires when you choose",
    soWhat: "1. Choose the tables, which become the role's grants. 2. Create a service user with no Snowflake login. 3. Issue a token tied to that role, with the lifetime you set. 4. Send the access pack and the token separately. Here, a CRO for one study got three tables and a 30-day token.",
    modules: ["GOV2", "DE2"],
    security: ["Each partner is a service user (PARTNER_SVC, PARTNER_COLLAB_SVC): it can't sign in to Snowflake's UI or use a password.", "The token is a programmatic access token restricted to one role, with a fixed expiry. It is stored as a secret and only ever shown masked."],
  },
  {
    id: "how-access", stage: "Onboard", title: "How access works", headline: "A token carries one role, and the role decides what a partner sees",
    soWhat: "Grants to that role choose the tables; policies on the tables decide the rows and columns, whichever engine reads them.",
    modules: ["GOV2", "DE2"], custom: "flow",
    security: ["Least privilege: the partner role holds SELECT on named tables only.", "Masking on DM.BIRTH_DATE and consent filtering on BIOSAMPLE check the role in the token. MH has a policy that keeps it inside the lab."],
  },
  {
    id: "second-partner", stage: "Onboard", title: "Add a second partner", headline: "Give a second partner access to the same tables",
    soWhat: "Partner B already has a token and a role, but no tables. Grant it access, and the same masking policy shows it the birth year where partner A sees nothing. Reset puts it back to no tables.",
    modules: ["GOV1", "GOV2"], custom: "partner",
    security: ["Partner B starts with no grants: a token alone shows nothing.", "The same policies apply to partner B without any change to them."],
  },
  {
    id: "discover", stage: "Discover", title: "What the partner can discover", headline: "The partner sees a catalogue of what it may use, before any data moves",
    soWhat: "Horizon answers the partner's engine with the tables its role can see: columns, size, freshness and whether policies apply. This is metadata only. Horizon is the librarian, not the shelf: it decides what the engine may read, and hands out short-lived access only when it says yes. Switch partners to see each one's catalogue.",
    modules: ["GOV2", "DE1"], custom: "discover", perPartner: true,
    security: ["The catalogue lists only the tables the partner's role is granted; partner B sees nothing until it is onboarded.", "Discovery reads no rows and hands out no storage access.", "Tables with policies are marked: their files are never handed to the partner's engine; Snowflake filters them first."],
  },
  {
    id: "request", stage: "Request", title: "The partner asks", headline: "A partner phones in a question; the rules run before anyone sees it",
    soWhat: "Same partner identity, narrower access: the partner gets one approved answer, not the tables. Log the request as the chosen partner. The rules choose a measure and breakdowns the partner is allowed, and check every group is big enough. Approve it and the answer becomes an Iceberg table in the partner's catalogue; that table is all it can read.",
    modules: ["GOV2", "GOV3"], custom: "request", perPartner: true,
    security: ["An owner-rights procedure applies the partner's rules: allowed measures and breakdowns only, and at least 5 subjects in every group.", "A steward decides. The partner never queries the source to get the answer.", "The answer table expires on the steward's date and can be revoked at any time."],
  },
  {
    id: "use", stage: "Use", title: "The APIs the partner can use", headline: "Run the partner's approved APIs, as the partner's engine does",
    soWhat: "These are the research questions approved for the chosen partner. Run shows each step: the token swap, the catalogue call for the table, and the result from the partner's Spark.",
    modules: ["DE1", "DE2"], custom: "use", perPartner: true,
    security: ["Each call uses the partner's own token, swapped for a short-lived access token scoped to the partner role.", "The token is never shown in full; the request shows it as dots.", "Only the breakdowns the API allows can be chosen, and groups under 5 are left out."],
  },
  {
    id: "engine", stage: "Engine", title: "Spark outside Snowflake", headline: "The partner's own Spark, wherever it runs, reads through one API",
    soWhat: "In this demo the engine runs in a container in the account, but it stands for the partner's Spark on-premises, on another cloud or on their data platform. It reaches the data only through Snowflake Horizon Catalog's Iceberg REST API, with no Snowflake login.",
    modules: ["GOV2", "DE1"], custom: "engine", perPartner: true,
    security: ["The catalogue decides access per role: Spark sees only the tables the role is granted.", "Masking and row access apply in Spark too: NULL birth dates for partner A, the birth year for partner B, consented biosamples only.", "For tables with policies the catalogue vends no storage credentials and requires server-side scan planning, where the policies apply. PyIceberg reads the files directly, so storage refuses it.", "Storage credentials are vended per table and are short-lived."],
  },
  {
    id: "access", stage: "Observe", title: "Who read what", headline: "Every read, from any engine, is on record in Snowflake",
    soWhat: "Access history shows which user read which Iceberg table, whether through Snowflake SQL or the Iceberg REST catalogue, and which policies applied. Run a read now, then refresh: a new read usually appears within two to three minutes.",
    modules: ["GOV1", "GOV2"], perPartner: true,
    security: ["Every read is audited in ACCESS_HISTORY, whichever engine made it, with the policies applied."],
  },
  {
    id: "next-steps", stage: "Close", title: "The path forward", headline: "Extend governed sharing to more partners and more data",
    soWhat: "The same pattern adds a partner in minutes: a role, a service user, a token and the grants.",
    modules: ["DA1"],
  },
]

function useStop(stop: string, enabled = true) {
  return useQuery<Record<string, Row[]>>({ queryKey: ["demo", stop], enabled, queryFn: async () => {
    const r = await fetch(`/api/demo/${stop}`); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j
  }})
}

function Result({ data }: { data: Record<string, Row[]> }) {
  return <div className="space-y-4">{Object.entries(data).map(([name, rows]) => <div key={name} className="overflow-x-auto rounded-lg border"><div className="border-b bg-muted px-3 py-2 text-xs font-semibold uppercase tracking-wide">{name.replaceAll("_", " ")}</div><table className="w-full text-sm"><thead><tr>{Object.keys(rows[0] ?? {}).map((c) => <th key={c} className="border-b px-3 py-2 text-left font-medium">{c}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{Object.values(row).map((v, j) => <td key={j} className="border-b px-3 py-2">{String(v ?? "")}</td>)}</tr>)}</tbody></table></div>)}</div>
}

function Security({ lines }: { lines: string[] }) {
  return (
    <div className="rounded-lg border border-emerald-500/40 bg-emerald-50/60 p-4 dark:bg-emerald-950/30">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4" /> Security at this stage</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  )
}

function AccessToolbar({ who, onRefresh, refreshing }: { who: Who; onRefresh: () => void; refreshing: boolean }) {
  const [read, setRead] = React.useState<Table | null>(null)
  const [busy, setBusy] = React.useState(false)
  async function readNow() {
    setBusy(true)
    setRead(await partnerPost({ kind: "sql", who, sql: "SELECT AESEV, COUNT(*) AS EVENTS FROM RAW_DATA.AE GROUP BY AESEV ORDER BY AESEV" }))
    setBusy(false)
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={readNow} disabled={busy}><Play className="size-4" /> {busy ? "Reading in Spark..." : "Run a read now"}</Button>
        <Button variant="outline" onClick={onRefresh} disabled={refreshing}><RefreshCw className={cn("size-4", refreshing && "animate-spin")} /> {refreshing ? "Refreshing..." : "Refresh"}</Button>
        <Button asChild variant="ghost"><Link href="/playground"><ExternalLink className="size-4" /> Partner data</Link></Button>
        <span className="text-xs text-muted-foreground">New reads usually take two to three minutes to appear.</span>
      </div>
      <ResultTable t={read} />
    </div>
  )
}

function ResetButton() {
  const qc = useQueryClient()
  const demo = useDemoRequest()
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState<string | null>(null)
  async function reset() {
    if (!window.confirm("Reset the demo? This revokes the demo's request and takes partner B's table grants away again.")) return
    setBusy(true); setNote(null)
    const done: string[] = []
    try {
      if (demo) {
        if (demo.status === "APPROVED") await postRequest({ action: "revoke", id: demo.id, reason: "Demo reset" })
        else if (demo.status === "PENDING_APPROVAL" || demo.status === "CANNOT_ANSWER") await postRequest({ action: "reject", id: demo.id, reason: "Demo reset" })
        saveDemoRequest(null); done.push(`request #${demo.id} closed`)
      }
      const r = await fetch("/api/demo/partner-b", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset" }) })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't reset partner B")
      done.push("partner B back to no tables")
      setNote(`Reset: ${done.join(", ")}.`)
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
    qc.invalidateQueries()
  }
  return (
    <span className="flex items-center gap-2">
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
      <Button variant="outline" size="sm" onClick={reset} disabled={busy}><RotateCcw className="size-4" /> {busy ? "Resetting..." : "Reset the demo"}</Button>
    </span>
  )
}

export function Tour({ initialTour, initialStop }: { initialTour?: string; initialStop?: string }) {
  const tour = TOURS.find((t) => t.id === initialTour) ?? TOURS[0]
  const stops = tour.stops.map((id) => STOPS.find((s) => s.id === id)!)
  const wanted = initialStop ? STOP_ALIASES[initialStop] ?? initialStop : undefined
  const [i, setI] = React.useState(Math.max(0, stops.findIndex((s) => s.id === wanted)))
  const [who, setWho] = React.useState<Who>("a")
  const stop = stops[i]
  const q = useStop(`research-${stop.id}`, !stop.custom)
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
  const stageOf = (s: Stop) => STAGES.indexOf(s.stage as (typeof STAGES)[number])
  const body = stop.custom === "flow" ? <AccessFlow />
    : stop.custom === "partner" ? <SecondPartner />
    : stop.custom === "discover" ? <PartnerCatalogue who={who} title="The partner's catalogue" />
    : stop.custom === "request" ? <RequestStage who={who} />
    : stop.custom === "use" ? <ApiRun who={who} />
    : stop.custom === "engine" ? <EngineStage who={who} />
    : q.isPending ? <Skeleton className="h-[300px]" />
    : q.isError ? <EmptyState variant="error" title="Couldn't load this stop" description={q.error.message} />
    : <Result data={q.data} />
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-2">
      <ol className="flex flex-wrap items-center gap-1" aria-label="Stages">
        {STAGES.map((st, n) => {
          const first = stops.findIndex((s) => s.stage === st)
          const active = stop.stage === st
          const done = n < stageOf(stop)
          return <li key={st} className="flex items-center gap-1">
            <button onClick={() => first >= 0 && setI(first)} aria-current={active ? "step" : undefined} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", active ? "border-primary bg-primary text-primary-foreground" : done ? "border-primary/40 text-primary" : "text-muted-foreground")}>{n + 1}. {st}</button>
            {n < STAGES.length - 1 && <ArrowRight className="size-3 text-muted-foreground" aria-hidden />}
          </li>
        })}
      </ol>
      <div className="ml-auto"><ResetButton /></div>
    </div>
    <Card><CardContent className="space-y-4 p-5 sm:p-6">
      <p className="text-xs font-medium uppercase tracking-wider text-primary">{stop.stage} · {i + 1} of {stops.length} · {stop.title}</p>
      <h2 className="text-xl font-semibold sm:text-2xl">{stop.headline}</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">{stop.soWhat}</p>
      {stop.perPartner && <PartnerSwitch who={who} onChange={setWho} />}
      {stop.id === "access" && <AccessToolbar who={who} onRefresh={refreshAccess} refreshing={refreshing} />}
      {body}
      {stop.id === "onboarding" && <AccessLevels highlight="grants" />}
      {stop.security && <Security lines={stop.security} />}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div className="flex gap-1.5 text-xs text-muted-foreground">How it&apos;s built: {stop.modules.map((m) => <Link key={m} href={`/module/${m}`}><Badge variant="outline">{m}</Badge></Link>)}</div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}><ArrowLeft className="size-4" /> Back</Button>
          <Button onClick={() => setI(Math.min(stops.length - 1, i + 1))} disabled={i === stops.length - 1}>Next <ArrowRight className="size-4" /></Button>
        </div>
      </div>
    </CardContent></Card>
    <p className="text-xs text-muted-foreground">All data is synthetic. The demo changes only partner B&apos;s grants and the request it logs; Reset the demo puts both back. The Requests and Partner data tabs show the same pieces in full.</p>
  </div>
}

"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Phone, RotateCcw, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

type Request = {
  REQUEST_ID: number; PARTNER_ROLE: string; PARTNER_LABEL: string | null; CHANNEL: string; QUESTION: string; LOGGED_BY: string
  SUBMITTED_AT: string; SPEC: { measure?: string; breakdowns?: string[]; study_id?: string; purpose?: string } | null
  FINAL_BREAKDOWNS: string[] | null; AGE_LEVEL: string | null; RULE_NOTES: string[] | null; SMALLEST_GROUP: number | null
  GROUPS_RETURNED: number | null; PREVIEW: Record<string, unknown>[] | null; STATUS: string; TABLE_NAME: string | null
  DECIDED_BY: string | null; DECIDED_AT: string | null; DECISION_REASON: string | null; DAYS: number | null
  EXPIRES_AT: string | null; MAX_DAYS: number | null
}

const STATUS: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  PENDING_APPROVAL: { label: "Waiting for you", variant: "default" },
  CANNOT_ANSWER: { label: "Can't be answered safely", variant: "destructive" },
  APPROVED: { label: "Approved", variant: "secondary" },
  REJECTED: { label: "Rejected", variant: "outline" },
  REVOKED: { label: "Revoked", variant: "outline" },
  EXPIRED: { label: "Expired", variant: "outline" },
}
const AGE_TEXT: Record<string, string> = { decade: "by decade", wide: "wide bands (under 30, 30s, 40s, 50s, 60 and over)", none: "" }

async function post(body: object) {
  const r = await fetch("/api/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const j = await r.json()
  if (!r.ok || j?.error) throw new Error(j?.error ?? "Failed")
  return j
}

function Preview({ rows }: { rows: Record<string, unknown>[] }) {
  if (!rows.length) return null
  const cols = Object.keys(rows[0])
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead><tr>{cols.map((c) => <th key={c} className="border-b bg-muted px-2 py-1 text-left font-medium">{c}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 10).map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="border-b px-2 py-1">{String(r[c] ?? "")}</td>)}</tr>)}</tbody>
      </table>
      {rows.length > 10 && <p className="px-2 py-1 text-xs text-muted-foreground">First 10 of {rows.length} preview rows.</p>}
    </div>
  )
}

function Detail({ r, onDone }: { r: Request; onDone: () => void }) {
  const [days, setDays] = React.useState(7)
  const [reason, setReason] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const max = r.MAX_DAYS ?? 30
  async function act(action: "approve" | "reject" | "revoke") {
    if (action !== "approve" && !reason.trim()) { setError("Give a reason, so the partner knows why."); return }
    setBusy(true); setError(null)
    try { await post({ action, id: r.REQUEST_ID, days, reason }); setReason(""); onDone() }
    catch (e) { setError(e instanceof Error ? e.message : "Failed") }
    finally { setBusy(false) }
  }
  const spec = r.SPEC ?? {}
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">Request {r.REQUEST_ID}: {r.PARTNER_LABEL ?? r.PARTNER_ROLE}</CardTitle>
          <Badge variant={STATUS[r.STATUS]?.variant ?? "outline"}>{STATUS[r.STATUS]?.label ?? r.STATUS}</Badge>
          <Badge variant="outline">{r.CHANNEL === "phone" ? "Phone, logged by " + r.LOGGED_BY : "Partner console"}</Badge>
        </div>
        <CardDescription>&ldquo;{r.QUESTION}&rdquo;</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1 text-sm">
            <p className="font-semibold">What the AI understood</p>
            <p>Measure: <code>{spec.measure ?? "-"}</code>{spec.study_id ? <> in <code>{spec.study_id}</code></> : null}</p>
            <p>Asked to break down by: {(spec.breakdowns ?? []).length ? (spec.breakdowns ?? []).map((b) => <code key={b} className="mr-1">{b}</code>) : "nothing"}</p>
            {spec.purpose && <p className="text-muted-foreground">{spec.purpose}</p>}
          </div>
          <div className="space-y-1 text-sm">
            <p className="font-semibold">What the rules allow</p>
            <p>Breakdowns: {(r.FINAL_BREAKDOWNS ?? []).length ? (r.FINAL_BREAKDOWNS ?? []).map((b) => <code key={b} className="mr-1">{b}</code>) : "a single total"}{r.AGE_LEVEL && AGE_TEXT[r.AGE_LEVEL] ? <span className="text-muted-foreground"> (age {AGE_TEXT[r.AGE_LEVEL]})</span> : null}</p>
            {r.SMALLEST_GROUP != null && <p>Smallest group: {r.SMALLEST_GROUP} subjects, {r.GROUPS_RETURNED} groups</p>}
            <ul className="list-disc space-y-0.5 pl-5">{(r.RULE_NOTES ?? []).map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
        </div>
        {r.PREVIEW && r.PREVIEW.length > 0 && <div className="space-y-1"><p className="text-sm font-semibold">Preview of what the partner would receive</p><Preview rows={r.PREVIEW} /></div>}
        {r.STATUS === "APPROVED" && <p className="text-sm">Shared as <code>{r.TABLE_NAME}</code> until {r.EXPIRES_AT}. The partner reads it through the Iceberg REST catalogue.</p>}
        {r.DECISION_REASON && r.STATUS !== "PENDING_APPROVAL" && <p className="text-sm text-muted-foreground">{r.DECIDED_BY ? `${r.DECIDED_BY}: ` : ""}{r.DECISION_REASON}</p>}
        {(r.STATUS === "PENDING_APPROVAL" || r.STATUS === "CANNOT_ANSWER" || r.STATUS === "APPROVED") && (
          <div className="space-y-2 border-t pt-3">
            <input className="w-full rounded-md border px-3 py-2 text-sm" placeholder={r.STATUS === "PENDING_APPROVAL" ? "Note or reason (needed to reject)" : "Reason (needed)"} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex flex-wrap items-center gap-2">
              {r.STATUS === "PENDING_APPROVAL" && (
                <>
                  <label className="text-sm">Share for
                    <select className="ml-2 rounded-md border px-2 py-1 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                      {[1, 3, 7, 14, 30].filter((d) => d <= max).map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""}</option>)}
                    </select>
                  </label>
                  <Button size="sm" onClick={() => act("approve")} disabled={busy}><Check className="size-4" /> Approve and share</Button>
                </>
              )}
              {(r.STATUS === "PENDING_APPROVAL" || r.STATUS === "CANNOT_ANSWER") && <Button size="sm" variant="outline" onClick={() => act("reject")} disabled={busy}><X className="size-4" /> Reject</Button>}
              {r.STATUS === "APPROVED" && <Button size="sm" variant="outline" onClick={() => act("revoke")} disabled={busy}><RotateCcw className="size-4" /> Revoke now</Button>}
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PhoneForm({ onDone }: { onDone: (id: number) => void }) {
  const [partner, setPartner] = React.useState("PARTNER_READER")
  const [question, setQuestion] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  async function submit() {
    setBusy(true); setError(null)
    try { const j = await post({ action: "log", partner, question }); setQuestion(""); onDone(j.request_id) }
    catch (e) { setError(e instanceof Error ? e.message : "Failed") }
    finally { setBusy(false) }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Phone className="size-4" /> Log a phone request</CardTitle>
        <CardDescription>Type the question as the partner asked it. It goes through the same rules as a request from the console.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <select className="w-full rounded-md border px-3 py-2 text-sm" value={partner} onChange={(e) => setPartner(e.target.value)}>
          <option value="PARTNER_READER">Partner A (analytics partner)</option>
          <option value="PARTNER_COLLAB">Partner B (research collaborator)</option>
        </select>
        <textarea className="h-20 w-full rounded-md border px-3 py-2 text-sm" placeholder="Can we have the number of subjects at each site by sex and age band for NOVA-202?" value={question} onChange={(e) => setQuestion(e.target.value)} />
        <Button size="sm" onClick={submit} disabled={busy || question.trim().length < 8}>{busy ? "Checking the rules..." : "Log request"}</Button>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}

/** The data steward's queue for partner data requests: review what the rules did, then approve, reject or revoke. */
export function DataRequests() {
  const qc = useQueryClient()
  const [selected, setSelected] = React.useState<number | null>(null)
  const q = useQuery<Request[]>({
    queryKey: ["data-requests"], refetchInterval: 20000,
    queryFn: async () => { const r = await fetch("/api/requests"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j },
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ["data-requests"] })
  const rows = q.data ?? []
  const current = rows.find((r) => r.REQUEST_ID === selected) ?? rows.find((r) => r.STATUS === "PENDING_APPROVAL") ?? rows[0]
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Requests</CardTitle><CardDescription>From the partner console and logged phone calls. Updates every 20 seconds.</CardDescription></CardHeader>
          <CardContent>
            {q.isPending ? <Skeleton className="h-40" /> : q.isError ? <p className="text-sm text-destructive">{q.error.message}</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No requests yet.</p> : (
              <ul className="divide-y">
                {rows.map((r) => (
                  <li key={r.REQUEST_ID}>
                    <button onClick={() => setSelected(r.REQUEST_ID)} className={`w-full space-y-1 px-2 py-2 text-left text-sm hover:bg-muted ${current?.REQUEST_ID === r.REQUEST_ID ? "bg-muted" : ""}`}>
                      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">#{r.REQUEST_ID}</span><Badge variant={STATUS[r.STATUS]?.variant ?? "outline"}>{STATUS[r.STATUS]?.label ?? r.STATUS}</Badge><span className="text-xs text-muted-foreground">{r.PARTNER_LABEL ?? r.PARTNER_ROLE}, {r.CHANNEL}, {r.SUBMITTED_AT}</span></div>
                      <p className="line-clamp-2">{r.QUESTION}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <PhoneForm onDone={(id) => { setSelected(id); refresh() }} />
      </div>
      <div>{current ? <Detail key={current.REQUEST_ID} r={current} onDone={refresh} /> : !q.isPending && <p className="text-sm text-muted-foreground">Pick a request to review it.</p>}</div>
    </div>
  )
}

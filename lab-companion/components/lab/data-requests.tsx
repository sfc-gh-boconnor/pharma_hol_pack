"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowDown, Check, Pencil, Phone, RotateCcw, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

type Request = {
  REQUEST_ID: number; PARTNER_ROLE: string; PARTNER_LABEL: string | null; CHANNEL: string; QUESTION: string; LOGGED_BY: string
  SUBMITTED_AT: string; SPEC: { measure?: string; breakdowns?: string[]; study_id?: string; purpose?: string; product?: string; needs_reason?: string[] } | null
  FINAL_BREAKDOWNS: string[] | null; AGE_LEVEL: string | null; RULE_NOTES: string[] | null; SMALLEST_GROUP: number | null
  GROUPS_RETURNED: number | null; PREVIEW: Record<string, unknown>[] | null; STATUS: string; TABLE_NAME: string | null
  DECIDED_BY: string | null; DECIDED_AT: string | null; DECISION_REASON: string | null; DAYS: number | null
  EXPIRES_AT: string | null; MAX_DAYS: number | null; RULE_TRACE: Trace[] | null; REVISED_BY: string | null
  KIND: string | null; GRANTED_HERE: boolean | null; REUSE_TABLE: string | null
}
export type Trace = { step: string; result: "pass" | "change" | "stop"; detail: string }
export type Rule = { PARTNER_ROLE: string; PARTNER_LABEL: string; ALLOWED_MEASURES: string[]; ALLOWED_BREAKDOWNS: string[]; MIN_GROUP: number; MAX_DAYS: number; REGISTRY_MIN_GROUP?: number; MAX_QUASI?: number }
type Data = { requests: Request[]; rules: Rule[]; studies: string[] }

const MEASURE_LABEL: Record<string, string> = {
  subjects: "Subjects", ae_events: "Adverse events", ae_subjects: "Subjects with an adverse event",
  mean_alt: "Mean ALT (liver test)", consented_samples: "Samples consented for sharing",
  eligible_people: "Eligible registry people (feasibility)", recruited_vs_eligible: "Recruited as a share of eligible (equity)",
  subjects_with_condition: "Subjects with a comorbidity",
}
const ALL_BREAKDOWNS = ["STUDY_ID", "ARM", "SEX", "AGE_BAND", "SITE_ID", "REGION", "IMD_QUINTILE", "ETHNIC_GROUP", "COMORBIDITY", "AESEV", "VISIT"]
const ONLY_WITH: Record<string, string[]> = { AESEV: ["ae_events", "ae_subjects"], VISIT: ["mean_alt"], COMORBIDITY: ["subjects_with_condition"] }
// registry measures count people in the recruitment pool, so trial-only breakdowns don't apply
const REGISTRY_MEASURES = ["eligible_people", "recruited_vs_eligible"]
const NOT_FOR_REGISTRY = ["ARM", "AESEV", "VISIT", "COMORBIDITY"]

/** The rules engine, in the order SUBMIT_DATA_REQUEST runs it. `rule` describes the check for one partner. */
const FLOW: { step: string; title: string; rule: (r?: Rule) => string }[] = [
  { step: "terms", title: "Understood terms", rule: () => "Words the research ontology knows (PHARMA_HOL.ONTOLOGY), such as \"heart problems\" for the heart and circulation body system, are passed to the AI as hints." },
  { step: "understand", title: "Understand the question", rule: () => "AI maps plain English to a measure, breakdowns and a study, chosen from the catalogue only. A steward can revise it." },
  { step: "catalogue", title: "In the catalogue?", rule: () => "Counts and means only. Names, dates, free text and row-level records stop here." },
  { step: "measure", title: "Measure allowed?", rule: (r) => r ? `Allowed: ${r.ALLOWED_MEASURES.map((m) => MEASURE_LABEL[m] ?? m).join(", ")}.` : "Each partner has a list of allowed measures." },
  { step: "breakdowns", title: "Breakdowns allowed?", rule: (r) => r ? `Allowed: ${r.ALLOWED_BREAKDOWNS.join(", ")}. Anything else is removed.` : "Breakdowns the partner can't have are removed." },
  { step: "fit", title: "Breakdowns fit the measure?", rule: () => "Severity only with adverse events; visit only with ALT; condition only with comorbidities; no arm, severity or visit for registry measures. Others are removed." },
  { step: "quasi", title: "Too much about people?", rule: (r) => `At most ${r?.MAX_QUASI ?? 3} breakdowns that describe people (sex, age, site, region, deprivation, ethnic group, condition). Site, then region, go first.` },
  { step: "small", title: "Small numbers", rule: (r) => `Every group needs at least ${r?.MIN_GROUP ?? 5} subjects, or ${r?.REGISTRY_MIN_GROUP ?? 10} with registry data. If not: widen age, merge ethnic group, conditions, region and deprivation, then remove breakdowns in turn.` },
  { step: "special", title: "Special category data?", rule: () => "Ethnic group and health conditions are special category data (UK GDPR Article 9). They can be shared in aggregate, but the steward must record why." },
  { step: "differencing", title: "Combines with an earlier answer?", rule: () => "Compared with answers the partner already holds: if subtracting one from the other leaves a small group, the steward must record why." },
  { step: "approval", title: "Steward approval", rule: (r) => `A person approves or rejects. Approved answers become a dynamic Iceberg table for up to ${r?.MAX_DAYS ?? 30} days.` },
]
const TONE: Record<string, string> = {
  pass: "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40",
  change: "border-amber-500 bg-amber-50 dark:bg-amber-950/40",
  stop: "border-red-500 bg-red-50 dark:bg-red-950/40",
  idle: "border-border bg-card",
  skipped: "border-dashed border-border bg-muted/40 text-muted-foreground",
}
const RESULT_TEXT: Record<string, string> = { pass: "Passed", change: "Changed", stop: "Stopped", skipped: "Not reached" }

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

export function Preview({ rows }: { rows: Record<string, unknown>[] }) {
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

/** The rules as a flow. With a trace, each box shows what happened to that request; without one, the rule itself. */
export function RuleFlow({ rule, trace }: { rule?: Rule; trace?: Trace[] | null }) {
  const byStep = new Map((trace ?? []).map((t) => [t.step, t]))
  const stopped = trace?.some((t) => t.result === "stop")
  return (
    <ol className="space-y-1">
      {FLOW.map((f, i) => {
        const t = byStep.get(f.step)
        const state = !trace ? "idle" : t ? t.result : stopped ? "skipped" : "idle"
        return (
          <li key={f.step}>
            {i > 0 && <ArrowDown className={`mx-auto size-4 ${state === "skipped" ? "text-muted-foreground/40" : "text-muted-foreground"}`} aria-hidden />}
            <div className={`rounded-md border-2 px-3 py-2 text-sm ${TONE[state]}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{i + 1}. {f.title}</span>
                {trace && <span className="text-xs font-medium">{RESULT_TEXT[state] ?? ""}</span>}
              </div>
              <p className="text-xs">{t ? t.detail : f.rule(rule)}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function ReviseForm({ r, rule, studies, onDone }: { r: Request; rule?: Rule; studies: string[]; onDone: () => void }) {
  const spec = r.SPEC ?? {}
  const allowedM = rule?.ALLOWED_MEASURES ?? Object.keys(MEASURE_LABEL)
  const [measure, setMeasure] = React.useState(spec.measure && allowedM.includes(spec.measure) ? spec.measure : allowedM[0])
  const [dims, setDims] = React.useState<string[]>((spec.breakdowns ?? []).filter((b) => ALL_BREAKDOWNS.includes(b)))
  const [study, setStudy] = React.useState(spec.study_id && studies.includes(spec.study_id) ? spec.study_id : "ALL")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const usable = (b: string) => (rule?.ALLOWED_BREAKDOWNS ?? ALL_BREAKDOWNS).includes(b) && (!ONLY_WITH[b] || ONLY_WITH[b].includes(measure))
    && !(REGISTRY_MEASURES.includes(measure) && NOT_FOR_REGISTRY.includes(b))
  async function run() {
    setBusy(true); setError(null)
    try { await post({ action: "revise", id: r.REQUEST_ID, measure, breakdowns: dims.filter(usable), study }); onDone() }
    catch (e) { setError(e instanceof Error ? e.message : "Failed") }
    finally { setBusy(false) }
  }
  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-sm font-semibold">Revise and re-check</p>
      <p className="text-xs text-muted-foreground">Turn the question into something the rules can answer, for example after a call back to the partner. Only this partner&apos;s allowed options are shown; the rules run again.</p>
      <div className="flex flex-wrap gap-2">
        <select className="rounded-md border px-2 py-1 text-sm" value={measure} onChange={(e) => setMeasure(e.target.value)}>
          {allowedM.map((m) => <option key={m} value={m}>{MEASURE_LABEL[m] ?? m}</option>)}
        </select>
        <select className="rounded-md border px-2 py-1 text-sm" value={study} onChange={(e) => setStudy(e.target.value)}>
          <option value="ALL">All studies</option>
          {studies.map((st) => <option key={st} value={st}>{st}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        {ALL_BREAKDOWNS.filter(usable).map((b) => (
          <label key={b} className="flex items-center gap-1">
            <input type="checkbox" checked={dims.includes(b)} onChange={(e) => setDims(e.target.checked ? [...dims, b] : dims.filter((x) => x !== b))} />
            <code>{b}</code>
          </label>
        ))}
      </div>
      <Button size="sm" variant="secondary" onClick={run} disabled={busy}><Pencil className="size-4" /> {busy ? "Checking the rules..." : "Re-check with the rules"}</Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

function Detail({ r, rule, studies, others, onDone }: { r: Request; rule?: Rule; studies: string[]; others: Request[]; onDone: () => void }) {
  const [days, setDays] = React.useState(7)
  const [reason, setReason] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const max = r.MAX_DAYS ?? 30
  const needsReason = r.SPEC?.needs_reason ?? []
  async function act(action: "approve" | "reject" | "revoke") {
    if (action !== "approve" && !reason.trim()) { setError("Give a reason, so the partner knows why."); return }
    if (action === "approve" && needsReason.length && !reason.trim()) { setError(`This answer includes ${needsReason.join(" and ")}: give a reason to approve it.`); return }
    setBusy(true); setError(null)
    try { await post({ action, id: r.REQUEST_ID, days, reason }); setReason(""); onDone() }
    catch (e) { setError(e instanceof Error ? e.message : "Failed") }
    finally { setBusy(false) }
  }
  const spec = r.SPEC ?? {}
  const isProduct = r.KIND === "product"
  const sharedWith = others.filter((o) => o.REQUEST_ID !== r.REQUEST_ID && o.STATUS === "APPROVED" && o.TABLE_NAME && o.TABLE_NAME === r.TABLE_NAME).map((o) => o.PARTNER_LABEL ?? o.PARTNER_ROLE)
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">Request {r.REQUEST_ID}: {r.PARTNER_LABEL ?? r.PARTNER_ROLE}</CardTitle>
          <Badge variant={STATUS[r.STATUS]?.variant ?? "outline"}>{STATUS[r.STATUS]?.label ?? r.STATUS}</Badge>
          {isProduct && <Badge variant="outline">Data product</Badge>}
          <Badge variant="outline">{r.CHANNEL === "phone" ? "Phone, logged by " + r.LOGGED_BY : "Partner console"}</Badge>
        </div>
        <CardDescription>&ldquo;{r.QUESTION}&rdquo;</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isProduct ? (
          <div className="space-y-1 text-sm">
            <p className="font-semibold">An existing governed table</p>
            <p>Product: <code>{spec.product ?? "-"}</code></p>
            <p>Table: <code>{r.TABLE_NAME ?? "-"}</code></p>
            <p className="text-muted-foreground">Nothing is built. Approving gives the partner read access to this table until the end date, and revoking takes that access back.</p>
          </div>
        ) : (<>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1 text-sm">
            <p className="font-semibold">{r.REVISED_BY ? `Revised by ${r.REVISED_BY}` : "What the AI understood"}</p>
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
        <div className="space-y-1">
          <p className="text-sm font-semibold">Path through the rules</p>
          {r.RULE_TRACE ? <RuleFlow rule={rule} trace={r.RULE_TRACE} /> : <p className="text-sm text-muted-foreground">This request was checked before the rule path was recorded. Revise it to see the path.</p>}
        </div>
        </>)}
        {r.STATUS === "CANNOT_ANSWER" && <p className="text-sm">The rules can&apos;t answer this as asked, so it can&apos;t be approved yet. Revise it below into something they can answer, or reject it.</p>}
        {!isProduct && r.STATUS === "PENDING_APPROVAL" && r.REUSE_TABLE && <p className="text-sm">An identical answer already exists as <code>{r.REUSE_TABLE}</code>. Approving shares it with this partner and builds no new table.</p>}
        {!isProduct && (r.STATUS === "PENDING_APPROVAL" || r.STATUS === "CANNOT_ANSWER") && <ReviseForm key={JSON.stringify(r.SPEC)} r={r} rule={rule} studies={studies} onDone={onDone} />}
        {r.PREVIEW && r.PREVIEW.length > 0 && <div className="space-y-1"><p className="text-sm font-semibold">Preview of what the partner would receive</p><Preview rows={r.PREVIEW} /></div>}
        {r.STATUS === "APPROVED" && <p className="text-sm">{isProduct ? "Access to" : "Shared as"} <code>{r.TABLE_NAME}</code> until {r.EXPIRES_AT}. The partner reads it through the Iceberg REST catalogue.{!isProduct && sharedWith.length > 0 ? ` The same answer is also shared with ${sharedWith.join(", ")}.` : ""}</p>}
        {r.DECISION_REASON && r.STATUS !== "PENDING_APPROVAL" && <p className="text-sm text-muted-foreground">{r.DECIDED_BY ? `${r.DECIDED_BY}: ` : ""}{r.DECISION_REASON}</p>}
        {(r.STATUS === "PENDING_APPROVAL" || r.STATUS === "CANNOT_ANSWER" || r.STATUS === "APPROVED") && (
          <div className="space-y-2 border-t pt-3">
            <input className="w-full rounded-md border px-3 py-2 text-sm" placeholder={r.STATUS === "PENDING_APPROVAL" ? (needsReason.length ? "Reason (needed: " + needsReason.join(" and ") + ")" : "Note or reason (needed to reject)") : "Reason (needed)"} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex flex-wrap items-center gap-2">
              {r.STATUS === "PENDING_APPROVAL" && (
                <>
                  <label className="text-sm">Share for
                    <select className="ml-2 rounded-md border px-2 py-1 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                      {[1, 3, 7, 14, 30].filter((d) => d <= max).map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""}</option>)}
                    </select>
                  </label>
                  <Button size="sm" onClick={() => act("approve")} disabled={busy}><Check className="size-4" /> {isProduct ? "Approve access" : r.REUSE_TABLE ? "Approve and reuse" : "Approve and share"}</Button>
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
  const [tab, setTab] = React.useState<"queue" | "rules">("queue")
  const q = useQuery<Data>({
    queryKey: ["data-requests"], refetchInterval: 20000,
    queryFn: async () => { const r = await fetch("/api/requests"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j },
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ["data-requests"] })
  const rows = q.data?.requests ?? []
  const rules = q.data?.rules ?? []
  const studies = q.data?.studies ?? []
  const ruleFor = (role: string) => rules.find((x) => x.PARTNER_ROLE === role)
  const current = rows.find((r) => r.REQUEST_ID === selected) ?? rows.find((r) => r.STATUS === "PENDING_APPROVAL") ?? rows[0]
  const tabs = (
    <div className="mb-4 inline-flex rounded-md border p-0.5" role="tablist">
      {(["queue", "rules"] as const).map((t) => (
        <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded px-3 py-1 text-sm ${tab === t ? "bg-muted font-semibold" : "text-muted-foreground"}`}>
          {t === "queue" ? "Requests" : "Rules"}
        </button>
      ))}
    </div>
  )
  if (tab === "rules") return (
    <div>
      {tabs}
      {q.isPending ? <Skeleton className="h-60" /> : <RulesView rules={rules} />}
    </div>
  )
  return (
    <div>
    {tabs}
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
                      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">#{r.REQUEST_ID}</span><Badge variant={STATUS[r.STATUS]?.variant ?? "outline"}>{STATUS[r.STATUS]?.label ?? r.STATUS}</Badge><span className="text-xs text-muted-foreground">{r.PARTNER_LABEL ?? r.PARTNER_ROLE}, {r.KIND === "product" ? "data product" : r.CHANNEL}, {r.SUBMITTED_AT}</span></div>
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
      <div>{current ? <Detail key={current.REQUEST_ID} r={current} rule={ruleFor(current.PARTNER_ROLE)} studies={studies} others={rows} onDone={refresh} /> : !q.isPending && <p className="text-sm text-muted-foreground">Pick a request to review it.</p>}</div>
    </div>
    </div>
  )
}

/** Each partner's rules, as data (LAB.REQUEST_RULES) and as the flow every request goes through. */
function RulesView({ rules }: { rules: Rule[] }) {
  const [role, setRole] = React.useState(rules[0]?.PARTNER_ROLE)
  const rule = rules.find((r) => r.PARTNER_ROLE === role)
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Request rules</CardTitle>
          <CardDescription>One row per partner in <code>PHARMA_HOL.LAB.REQUEST_RULES</code>. Change a row and the next request follows the new rule.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead><tr>{["Partner", "Measures", "Breakdowns", "Smallest group", "Longest share"].map((h) => <th key={h} className="border-b bg-muted px-2 py-1 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.PARTNER_ROLE} onClick={() => setRole(r.PARTNER_ROLE)} className={`cursor-pointer align-top hover:bg-muted ${r.PARTNER_ROLE === role ? "bg-muted" : ""}`}>
                    <td className="border-b px-2 py-1"><span className="font-semibold">{r.PARTNER_LABEL}</span><br /><code className="text-xs">{r.PARTNER_ROLE}</code></td>
                    <td className="border-b px-2 py-1">{r.ALLOWED_MEASURES.map((m) => MEASURE_LABEL[m] ?? m).join(", ")}</td>
                    <td className="border-b px-2 py-1">{r.ALLOWED_BREAKDOWNS.map((b) => <code key={b} className="mr-1">{b}</code>)}{ALL_BREAKDOWNS.filter((b) => !r.ALLOWED_BREAKDOWNS.includes(b)).map((b) => <s key={b} className="mr-1 text-xs text-muted-foreground">{b}</s>)}</td>
                    <td className="border-b px-2 py-1">{r.MIN_GROUP} subjects</td>
                    <td className="border-b px-2 py-1">{r.MAX_DAYS} days</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Crossed out: breakdowns this partner can&apos;t have. Fixed rules for everyone: severity only with adverse events, visit only with ALT, and no row-level data.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">How a request flows: {rule?.PARTNER_LABEL ?? ""}</CardTitle>
          <CardDescription>Pick a partner in the table. Open a request to see the path it took: green passed, amber changed, red stopped.</CardDescription>
        </CardHeader>
        <CardContent><RuleFlow rule={rule} /></CardContent>
      </Card>
    </div>
  )
}

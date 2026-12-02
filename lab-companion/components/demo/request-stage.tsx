"use client"

import * as React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, ExternalLink, Phone, RotateCcw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Preview, RuleFlow, type Rule, type Trace } from "@/components/lab/data-requests"
import { PARTNERS, ResultTable, partnerPost, type Table, type Who } from "@/components/lab/partner-shared"
import { engineTable, postRequest, saveDemoRequest, useDemoRequest } from "@/components/demo/demo-state"
import { AccessLevels } from "@/components/demo/access-levels"

const QUESTION: Record<Who, string> = {
  a: "How many adverse events were there in each study, broken down by severity?",
  b: "What is the mean ALT for each treatment arm at each visit?",
}

type Logged = { request_id: number; status: string; breakdowns?: string[]; smallest_group?: number | null; groups?: number | null; preview?: Record<string, unknown>[]; trace?: Trace[]; notes?: string[] }

/** Request: log a phone request as the chosen partner, show the rules, approve, and read the answer as the partner. */
export function RequestStage({ who }: { who: Who }) {
  const qc = useQueryClient()
  const partner = PARTNERS.find((p) => p.id === who)!
  const demo = useDemoRequest()
  const rules = useQuery<{ rules: Rule[] }>({ queryKey: ["requests"], queryFn: async () => { const r = await fetch("/api/requests"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j } })
  const rule = rules.data?.rules.find((r) => r.PARTNER_ROLE === partner.role)
  const [question, setQuestion] = React.useState(QUESTION[who])
  const [logged, setLogged] = React.useState<Logged | null>(null)
  const [answer, setAnswer] = React.useState<Table | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  React.useEffect(() => { setQuestion(QUESTION[who]); setLogged(null); setAnswer(null); setError(null) }, [who])

  const mine = demo && demo.who === who ? demo : null
  async function act(name: string, fn: () => Promise<void>) {
    setBusy(name); setError(null)
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    setBusy(null)
    qc.invalidateQueries({ queryKey: ["requests"] })
  }
  const log = () => act("log", async () => {
    const j = (await postRequest({ action: "log", partner: partner.role, question })) as Logged
    setLogged(j); setAnswer(null)
    saveDemoRequest({ id: j.request_id, who, status: j.status })
  })
  const approve = () => act("approve", async () => {
    if (!mine) return
    const j = await postRequest({ action: "approve", id: mine.id, days: 7, reason: "Approved in the External sharing demo" })
    saveDemoRequest({ ...mine, status: "APPROVED", table: j.table })
  })
  const readAnswer = () => act("read", async () => {
    if (!mine?.table) return
    setAnswer(await partnerPost({ kind: "sql", who, sql: `SELECT * FROM ${engineTable(mine.table)} LIMIT 50` }))
  })
  const revoke = () => act("revoke", async () => {
    if (!mine) return
    if (mine.status === "APPROVED") await postRequest({ action: "revoke", id: mine.id, reason: "Demo reset" })
    else if (mine.status === "PENDING_APPROVAL" || mine.status === "CANNOT_ANSWER") await postRequest({ action: "reject", id: mine.id, reason: "Demo reset" })
    saveDemoRequest(null); setLogged(null); setAnswer(null)
  })

  return (
    <div className="space-y-4">
      <AccessLevels highlight="request" />
      <div className="space-y-2 rounded-lg border p-4">
        <p className="text-sm font-semibold">1. {partner.label} phones in a question</p>
        <textarea className="h-20 w-full rounded-md border bg-background p-2 text-sm" value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="The partner's question" />
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={log} disabled={busy !== null || question.trim().length < 8}><Phone className="size-4" /> {busy === "log" ? "Running the rules..." : "Log the request"}</Button>
          {mine && <span className="text-sm text-muted-foreground">Request #{mine.id} <Badge variant="outline">{mine.status.replace("_", " ").toLowerCase()}</Badge></span>}
          <Button asChild variant="ghost" size="sm"><Link href="/requests"><ExternalLink className="size-4" /> Open in Requests</Link></Button>
        </div>
      </div>

      {logged && (
        <div className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-semibold">2. The rules run before a steward sees it</p>
          <p className="text-sm text-muted-foreground">
            Breakdowns kept: {logged.breakdowns?.join(", ") || "none"}. Smallest group: {logged.smallest_group ?? "-"} (at least {rule?.MIN_GROUP ?? 5} needed). {logged.groups ?? 0} groups returned.
          </p>
          <RuleFlow rule={rule} trace={logged.trace ?? null} />
          {logged.preview && logged.preview.length > 0 && <div className="space-y-1"><p className="text-sm font-semibold">Preview of what the partner would receive</p><Preview rows={logged.preview} /></div>}
        </div>
      )}

      {mine && (
        <div className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-semibold">3. The steward decides</p>
          {mine.status === "PENDING_APPROVAL" && <Button onClick={approve} disabled={busy !== null}><Check className="size-4" /> {busy === "approve" ? "Building the answer table..." : "Approve for 7 days"}</Button>}
          {mine.status === "CANNOT_ANSWER" && <p className="text-sm">The rules can&apos;t answer this as asked. Revise it in Requests, or reword the question and log it again.</p>}
          {mine.status === "APPROVED" && mine.table && (
            <div className="space-y-2">
              <p className="text-sm">Approved. The answer is now the Iceberg table <code>{mine.table}</code> in the partner&apos;s catalogue, until the expiry date.</p>
              <Button variant="outline" onClick={readAnswer} disabled={busy !== null}>{busy === "read" ? "Reading in Spark..." : "Read it as the partner, in Spark"}</Button>
              <ResultTable t={answer} />
            </div>
          )}
          <Button variant="outline" onClick={revoke} disabled={busy !== null}><RotateCcw className="size-4" /> {mine.status === "APPROVED" ? "Revoke" : "Withdraw"}</Button>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

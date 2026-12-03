"use client"

import { useEffect, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, Pause, Play, Plus, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { postJson } from "@/components/lab/use-lab-mode"
import { cn } from "@/lib/utils"

type Pool = { name: string; family: string; state: string; minNodes: number; maxNodes: number; activeNodes: number; autoSuspendSecs: number; attendees: number | null }
type Estimate = { attendees: number; peak_nodes: number; node_limit: number; warnings: string[] }
type Session = { start: string; end: string; warm: number }
type Task = { name: string; state: string; schedule: string }
type Capacity = {
  pools: Pool[]
  estimate: Estimate | null
  labCompanion: { status: string; min: number; max: number; current: number } | null
  warehouse: { min: number; max: number; running: number; state: string } | null
  attendeeApps: Record<string, number> | null
  sessions: Session[]
  tasks: Task[]
  partner: { services: PartnerService[]; pool: { name: string; state: string; family: string } | null } | null
}
type PartnerService = { name: string; label: string; status: string; autoSuspendSecs: number }

const UP = new Set(["RUNNING", "READY", "PENDING", "RESUMING"])

const STEP: Record<string, string> = { WAKE: "Warm up", SETTLE: "Settle", SLEEP: "Sleep" }

/** An ISO time as the value of a datetime-local input, in this browser's time zone. */
function toLocalInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** "USING CRON 52 8 30 11 * UTC" -> when it runs, in this browser's time zone. */
function cronWhen(schedule: string): string {
  const m = /CRON (\d+) (\d+) (\d+) (\d+) \* UTC/.exec(schedule)
  if (!m) return schedule
  const year = new Date().getUTCFullYear()
  const d = new Date(Date.UTC(year, Number(m[4]) - 1, Number(m[3]), Number(m[2]), Number(m[1])))
  return d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
}

function Field(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn("h-9 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", p.className)} />
}

/** Facilitator > Admin: the lab's compute (pools, Lab Companion, attendee apps, warehouse) and the session schedule. */
export function ComputeCard() {
  const qc = useQueryClient()
  const q = useQuery<Capacity>({
    queryKey: ["capacity"],
    queryFn: async () => {
      const r = await fetch("/api/capacity")
      if (!r.ok) throw new Error((await r.json()).error ?? "Failed")
      return r.json()
    },
    refetchInterval: 60_000,
  })
  const [draft, setDraft] = useState<{ start: string; end: string; warm: number }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const data = q.data
  useEffect(() => {
    if (data && draft === null) setDraft(data.sessions.map((s) => ({ start: toLocalInput(s.start), end: toLocalInput(s.end), warm: s.warm })))
  }, [data, draft])
  if (!data) return null
  const notebook = data.pools.filter((p) => p.name.startsWith("NOTEBOOK_POOL"))
  const training = data.pools.find((p) => p.name === "DS_TRAINING_POOL")
  const est = data.estimate
  const apps = data.attendeeApps ?? {}
  const running = (apps.RUNNING ?? 0) + (apps.RESUMING ?? 0)
  const suspended = apps.SUSPENDED ?? 0
  const warmNodes = (warm: number) => notebook.reduce((n, p) => n + Math.max(1, Math.ceil((p.attendees ?? 0) * warm)), 0)

  async function act(fn: () => Promise<string>) {
    setBusy(true); setNote(null)
    try { setNote(await fn()) }
    catch (e) { setNote(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(false); qc.invalidateQueries({ queryKey: ["capacity"] }) }
  }
  const saveSessions = () => act(async () => {
    const sessions = (draft ?? []).map((s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString(), warm: s.warm }))
    const r = await postJson<any>("/api/capacity", { sessions })
    setDraft(null)
    return `Scheduled ${r.tasks?.length ?? 0} task${r.tasks?.length === 1 ? "" : "s"} for ${r.sessions ?? 0} session${r.sessions === 1 ? "" : "s"}.`
  })
  const apps_ = (action: "SUSPEND" | "RESUME") => act(async () => {
    const r = await postJson<any>("/api/capacity", { apps: action })
    return `${action === "SUSPEND" ? "Suspended" : "Resumed"} ${r.changed?.length ?? 0} attendee app${r.changed?.length === 1 ? "" : "s"}.${r.failed?.length ? ` ${r.failed.length} couldn't be changed.` : ""}`
  })
  const partnerUp = (data.partner?.services ?? []).some((s) => UP.has(s.status))
  const partner_ = (action: "SUSPEND" | "RESUME") => act(async () => {
    const r = await postJson<any>("/api/capacity", { partner: action })
    if (r.error) throw new Error(r.error)
    const failed = r.failed?.length ? ` ${r.failed.map((f: any) => f.error).join("; ")}` : ""
    return action === "SUSPEND"
      ? `Suspending the partner services. The partner pool suspends about 15 minutes after.${failed}`
      : `Starting the partner services: about 2 minutes, then JupyterLab and the Playground answer again.${failed}`
  })
  const set = (i: number, k: "start" | "end" | "warm", v: string) =>
    setDraft((d) => (d ?? []).map((s, j) => (j === i ? { ...s, [k]: k === "warm" ? Math.min(1, Math.max(0, Number(v) / 100)) : v } : s)))
  const addDay = () => setDraft((d) => {
    const list = d ?? []
    const last = list[list.length - 1]
    const next = (v: string, fallback: string) => (v ? toLocalInput(new Date(new Date(v).getTime() + 86_400_000).toISOString()) : fallback)
    const today = toLocalInput(new Date().toISOString()).slice(0, 10)
    return [...list, { start: next(last?.start ?? "", `${today}T09:00`), end: next(last?.end ?? "", `${today}T17:00`), warm: last?.warm ?? 0.33 }]
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Compute</CardTitle>
        <CardDescription>
          Ceilings are set for the whole room and only go up during the lab, so nobody's notebook is cut off. You pay only for what runs.
          Every 100 attendees get their own notebook pool, and an attendee keeps theirs.
          {est && ` At peak the lab could use ${est.peak_nodes} of the ${est.node_limit} compute pool nodes Snowflake allows per account.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {(est?.warnings ?? []).map((w) => (
          <p key={w} role="alert" className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">{w}</p>
        ))}
        {note && <p className="rounded-md border bg-muted/40 p-3 text-sm" role="status">{note}</p>}

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><CalendarClock className="h-4 w-4" />Sessions</h3>
          <p className="text-xs text-muted-foreground">
            One row per day, in your time zone. 20 minutes before each start the lab wakes and each notebook pool keeps a share of its attendees&apos; nodes running,
            so the first notebooks don&apos;t wait for new nodes. An hour after the start the pools go back to 1 node; 30 minutes after the end the lab sleeps
            and attendees&apos; apps are suspended.
          </p>
          {(draft ?? []).length > 0 && (
            <div className="space-y-2">
              {(draft ?? []).map((s, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <label className="grid gap-1 text-xs">Start<Field type="datetime-local" value={s.start} onChange={(e) => set(i, "start", e.target.value)} aria-label={`Session ${i + 1} start`} /></label>
                  <label className="grid gap-1 text-xs">End<Field type="datetime-local" value={s.end} onChange={(e) => set(i, "end", e.target.value)} aria-label={`Session ${i + 1} end`} /></label>
                  <label className="grid gap-1 text-xs">Warm-up %<Field type="number" min={0} max={100} step={5} className="w-20" value={Math.round(s.warm * 100)} onChange={(e) => set(i, "warm", e.target.value)} aria-label={`Session ${i + 1} warm-up percent`} /></label>
                  <span className="pb-2 text-xs text-muted-foreground">≈ {warmNodes(s.warm)} warm node{warmNodes(s.warm) === 1 ? "" : "s"}</span>
                  <Button size="sm" variant="ghost" aria-label={`Remove session ${i + 1}`} onClick={() => setDraft((d) => (d ?? []).filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={addDay}><Plus className="h-4 w-4" />Add a day</Button>
            <Button size="sm" disabled={busy || draft === null} onClick={saveSessions}>Save and schedule</Button>
          </div>
          {data.tasks.length > 0 && (
            <ul className="text-xs text-muted-foreground">
              {data.tasks.map((t) => {
                const step = /LAB_(WAKE|SETTLE|SLEEP)/.exec(t.name)?.[1] ?? ""
                return <li key={t.name}>{STEP[step] ?? t.name}: {cronWhen(t.schedule)}{t.state !== "started" ? " (done)" : ""}</li>
              })}
            </ul>
          )}
        </section>

        <Table bordered>
          <TableHeader>
            <TableRow><TableHead>What</TableHead><TableHead>Runs on</TableHead><TableHead className="text-right">Attendees</TableHead><TableHead className="text-right">Min / max</TableHead><TableHead className="text-right">Running</TableHead><TableHead>State</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {notebook.map((p) => (
              <TableRow key={p.name}>
                <TableCell className="font-mono text-xs">{p.name}</TableCell>
                <TableCell className="font-mono text-xs">{p.family}</TableCell>
                <TableCell className="text-right text-xs">{p.attendees ?? "-"}</TableCell>
                <TableCell className="text-right text-xs">{p.minNodes} / {p.maxNodes} nodes{p.autoSuspendSecs === 0 && <div className="text-muted-foreground">warm</div>}</TableCell>
                <TableCell className="text-right text-xs">{p.activeNodes}</TableCell>
                <TableCell><Badge variant={p.state === "SUSPENDED" ? "secondary" : "success"}>{p.state.toLowerCase()}</Badge></TableCell>
              </TableRow>
            ))}
            {training && (
              <TableRow>
                <TableCell className="text-xs">Model training (DS1, DS2, DS4)<div className="font-mono text-muted-foreground">{training.name}</div></TableCell>
                <TableCell className="font-mono text-xs">{training.family}</TableCell>
                <TableCell className="text-right text-xs">-</TableCell>
                <TableCell className="text-right text-xs">{training.minNodes} / {training.maxNodes} nodes</TableCell>
                <TableCell className="text-right text-xs">{training.activeNodes}</TableCell>
                <TableCell><Badge variant={training.state === "SUSPENDED" ? "secondary" : "success"}>{training.state.toLowerCase()}</Badge></TableCell>
              </TableRow>
            )}
            {data.labCompanion && (
              <TableRow>
                <TableCell className="text-xs">Lab Companion</TableCell>
                <TableCell className="text-xs">App Runtime</TableCell>
                <TableCell className="text-right text-xs">-</TableCell>
                <TableCell className="text-right text-xs">{data.labCompanion.min} / {data.labCompanion.max} instances</TableCell>
                <TableCell className="text-right text-xs">{data.labCompanion.current}</TableCell>
                <TableCell><Badge variant={data.labCompanion.status === "RUNNING" ? "success" : "secondary"}>{data.labCompanion.status.toLowerCase()}</Badge></TableCell>
              </TableRow>
            )}
            <TableRow>
              <TableCell className="text-xs">Attendees&apos; apps (APP1)</TableCell>
              <TableCell className="text-xs">App Runtime</TableCell>
              <TableCell className="text-right text-xs">-</TableCell>
              <TableCell className="text-right text-xs">-</TableCell>
              <TableCell className="text-right text-xs">{running}{suspended > 0 && <div className="text-muted-foreground">{suspended} suspended</div>}</TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" disabled={busy || running === 0} title="Suspend every attendee app" aria-label="Suspend every attendee app" onClick={() => apps_("SUSPEND")}><Pause className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" disabled={busy || suspended === 0} title="Resume every attendee app" aria-label="Resume every attendee app" onClick={() => apps_("RESUME")}><Play className="h-4 w-4" /></Button>
                </div>
              </TableCell>
            </TableRow>
            {data.warehouse && (
              <TableRow>
                <TableCell className="font-mono text-xs">PHARMA_WH</TableCell>
                <TableCell className="text-xs">Warehouse</TableCell>
                <TableCell className="text-right text-xs">-</TableCell>
                <TableCell className="text-right text-xs">{data.warehouse.min} / {data.warehouse.max} clusters</TableCell>
                <TableCell className="text-right text-xs">{data.warehouse.running}</TableCell>
                <TableCell><Badge variant={data.warehouse.state === "SUSPENDED" ? "secondary" : "success"}>{data.warehouse.state.toLowerCase()}</Badge></TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {data.partner && (
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Partner services</h3>
              {partnerUp
                ? <Button size="sm" variant="outline" disabled={busy} onClick={() => partner_("SUSPEND")}><Pause className="h-4 w-4" />Suspend both</Button>
                : <Button size="sm" disabled={busy} onClick={() => partner_("RESUME")}><Play className="h-4 w-4" />Start both</Button>}
            </div>
            <p className="text-xs text-muted-foreground">
              The partner&apos;s Spark engine and JupyterLab, on their own pool. The engine suspends after an idle hour and wakes on its next query (about 15 seconds);
              JupyterLab runs until you suspend it here or the lab sleeps after a session. Both start again when the lab wakes.
            </p>
            <Table bordered>
              <TableHeader>
                <TableRow><TableHead>Service</TableHead><TableHead>Runs on</TableHead><TableHead>Idle suspend</TableHead><TableHead>State</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {data.partner.services.map((s) => (
                  <TableRow key={s.name}>
                    <TableCell className="text-xs">{s.label}<div className="font-mono text-muted-foreground">{s.name}</div></TableCell>
                    <TableCell className="font-mono text-xs">{data.partner?.pool ? `${data.partner.pool.name} (${data.partner.pool.family})` : "-"}</TableCell>
                    <TableCell className="text-xs">{s.autoSuspendSecs > 0 ? `after ${Math.round(s.autoSuspendSecs / 60)} min` : "off (on the lab schedule)"}</TableCell>
                    <TableCell><Badge variant={UP.has(s.status) ? "success" : "secondary"}>{s.status.toLowerCase()}</Badge></TableCell>
                  </TableRow>
                ))}
                {data.partner.pool && (
                  <TableRow>
                    <TableCell className="text-xs">Partner pool<div className="font-mono text-muted-foreground">{data.partner.pool.name}</div></TableCell>
                    <TableCell className="font-mono text-xs">{data.partner.pool.family}</TableCell>
                    <TableCell className="text-xs">15 min after both services stop</TableCell>
                    <TableCell><Badge variant={data.partner.pool.state === "SUSPENDED" ? "secondary" : "success"}>{data.partner.pool.state.toLowerCase()}</Badge></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </section>
        )}
      </CardContent>
    </Card>
  )
}

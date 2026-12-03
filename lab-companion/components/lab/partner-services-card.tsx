"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Pause, Play } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { postJson } from "@/components/lab/use-lab-mode"

type Service = { name: string; label: string; status: string; autoSuspendSecs: number }
type Status = { installed: boolean; services: Service[]; pool: { name: string; state: string; family: string } | null }

const UP = new Set(["RUNNING", "READY", "PENDING", "RESUMING"])
const MOVING = new Set(["PENDING", "RESUMING", "SUSPENDING"])

/** Facilitator > Admin: the partner's Spark engine and JupyterLab (share-demo/sql/09_partner_services.sql), with a start / suspend switch. */
export function PartnerServicesCard() {
  const qc = useQueryClient()
  const q = useQuery<Status>({
    queryKey: ["partner-services"],
    queryFn: async () => {
      const r = await fetch("/api/partner-services")
      if (!r.ok) throw new Error((await r.json()).error ?? "Failed")
      return r.json()
    },
    // quicker while a service is starting or stopping
    refetchInterval: (query) => ((query.state.data?.services ?? []).some((s) => MOVING.has(s.status)) ? 10_000 : 60_000),
  })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const data = q.data
  if (!data?.installed) return null
  const up = data.services.some((s) => UP.has(s.status))

  async function toggle(action: "SUSPEND" | "RESUME", service?: string) {
    setBusy(true); setNote(null)
    try {
      const r = await postJson<any>("/api/partner-services", service ? { action, service } : { action })
      if (r.error) throw new Error(r.error)
      const failed = r.failed?.length ? ` ${r.failed.map((f: { error: string }) => f.error).join("; ")}` : ""
      const which = service ? (service === "PARTNER_ENGINE" ? "the Spark engine" : "JupyterLab") : "the partner services"
      setNote(action === "SUSPEND"
        ? `Suspending ${which}. The partner pool suspends about 15 minutes after.${failed}`
        : `Starting ${which}: about 2 minutes${service === "PARTNER_ENGINE" ? "" : ", then JupyterLab answers again"}.${failed}`)
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      qc.invalidateQueries({ queryKey: ["partner-services"] })
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Partner services</CardTitle>
          <CardDescription>
            The partner&apos;s Spark engine and JupyterLab, on their own pool. The engine suspends after an idle hour and wakes on its next query (about 15 seconds);
            JupyterLab runs until you suspend it here or the lab sleeps after a session. Both start again when the lab wakes.
          </CardDescription>
        </div>
        {up
          ? <Button size="sm" variant="outline" disabled={busy} onClick={() => toggle("SUSPEND")}><Pause className="h-4 w-4" />Suspend both</Button>
          : <Button size="sm" disabled={busy} onClick={() => toggle("RESUME")}><Play className="h-4 w-4" />Start both</Button>}
      </CardHeader>
      <CardContent className="space-y-3">
        {note && <p className="rounded-md border bg-muted/40 p-3 text-sm" role="status">{note}</p>}
        <Table bordered>
          <TableHeader>
            <TableRow><TableHead>Service</TableHead><TableHead>Runs on</TableHead><TableHead>Idle suspend</TableHead><TableHead>State</TableHead><TableHead>Switch</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {data.services.map((s) => (
              <TableRow key={s.name}>
                <TableCell className="text-xs">{s.label}<div className="font-mono text-muted-foreground">{s.name}</div></TableCell>
                <TableCell className="font-mono text-xs">{data.pool?.name ?? "-"}</TableCell>
                <TableCell className="text-xs">{s.autoSuspendSecs > 0 ? `after ${Math.round(s.autoSuspendSecs / 60)} min` : "off (lab schedule)"}</TableCell>
                <TableCell><Badge variant={UP.has(s.status) ? "success" : "secondary"}>{s.status.toLowerCase()}</Badge></TableCell>
                <TableCell>
                  {UP.has(s.status)
                    ? <Button size="sm" variant="outline" disabled={busy || MOVING.has(s.status)} onClick={() => toggle("SUSPEND", s.name)}><Pause className="h-4 w-4" />Stop</Button>
                    : <Button size="sm" disabled={busy || MOVING.has(s.status)} onClick={() => toggle("RESUME", s.name)}><Play className="h-4 w-4" />Start</Button>}
                </TableCell>
              </TableRow>
            ))}
            {data.pool && (
              <TableRow>
                <TableCell className="text-xs">Partner pool<div className="font-mono text-muted-foreground">{data.pool.name}</div></TableCell>
                <TableCell className="font-mono text-xs">{data.pool.family}</TableCell>
                <TableCell className="text-xs">15 min after both services stop</TableCell>
                <TableCell><Badge variant={data.pool.state === "SUSPENDED" ? "secondary" : "success"}>{data.pool.state.toLowerCase()}</Badge></TableCell>
                <TableCell />
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

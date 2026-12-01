"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { RefreshCw, RotateCcw, UserPlus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

type View = {
  tablesVisible: number | null
  birthDates: (string | null)[][] | null
  birthDatesError: string | null
  biosamples: number | null
  biosamplesError: string | null
}
type Data = { status: string; a: View; b: View; readAt?: string; fromCache?: boolean }

function PartnerColumn({ title, role, view, note }: { title: string; role: string; view: View; note: string }) {
  const blocked = !view.birthDates
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">role <code>{role}</code></p>
        </div>
        <Badge variant={blocked ? "outline" : "secondary"}>{blocked ? "no tables visible" : `${view.tablesVisible ?? 0} tables visible`}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">{note}</p>
      {blocked ? (
        <p className="rounded-md bg-muted p-3 text-sm">The catalogue lists no tables for this role, so its engine can't read the subject table.</p>
      ) : (
        <table className="w-full text-sm">
          <thead><tr><th className="border-b px-2 py-1 text-left font-medium">Subject</th><th className="border-b px-2 py-1 text-left font-medium">Birth date as the partner sees it</th></tr></thead>
          <tbody>{view.birthDates!.map((r) => <tr key={r[0]}><td className="border-b px-2 py-1">{r[0]}</td><td className="border-b px-2 py-1">{r[1] === null ? <span className="italic text-muted-foreground">NULL (hidden)</span> : `${r[1]} (year only)`}</td></tr>)}</tbody>
        </table>
      )}
      <p className="text-sm">Biosamples visible: <span className="font-semibold">{view.biosamples === null ? "none" : view.biosamples.toLocaleString()}</span> <span className="text-muted-foreground">(only externally consented samples)</span></p>
    </div>
  )
}

/** The executive demo's live walk-through: grant partner B access, compare what each partner reads, reset to default. */
export function SecondPartner() {
  const qc = useQueryClient()
  const [ran, setRan] = React.useState<string[] | null>(null)
  const [busy, setBusy] = React.useState<null | "grant" | "reset" | "live">(null)
  const [error, setError] = React.useState<string | null>(null)
  const q = useQuery<Data>({
    queryKey: ["demo", "partner-b"],
    queryFn: async () => { const r = await fetch("/api/demo/partner-b"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j },
  })

  async function act(action: "grant" | "reset") {
    if (action === "reset" && !window.confirm("Reset to default? Partner B loses its table grants and sees nothing again.")) return
    setBusy(action); setError(null)
    try {
      const r = await fetch("/api/demo/partner-b", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? "Failed")
      setRan(j.ran)
      await qc.invalidateQueries({ queryKey: ["demo"] })
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed")
    } finally {
      setBusy(null)
    }
  }

  async function rereadLive() {
    setBusy("live"); setError(null)
    try {
      const r = await fetch("/api/demo/partner-b?live=1")
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? "Failed")
      qc.setQueryData(["demo", "partner-b"], j)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed")
    } finally {
      setBusy(null)
    }
  }

  const granted = q.data?.status === "granted"
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => act("grant")} disabled={busy !== null || q.isPending || granted}><UserPlus className="size-4" /> {busy === "grant" ? "Granting..." : "Grant partner B access"}</Button>
        <Button variant="outline" onClick={() => act("reset")} disabled={busy !== null || q.isPending || q.data?.status === "default"}><RotateCcw className="size-4" /> {busy === "reset" ? "Resetting..." : "Reset to default"}</Button>
        <Button variant="ghost" onClick={rereadLive} disabled={busy !== null || q.isPending}><RefreshCw className={`size-4 ${busy === "live" ? "animate-spin" : ""}`} /> {busy === "live" ? "Reading through the engine..." : "Re-read live"}</Button>
        <span className="text-sm text-muted-foreground">Partner B: {q.isPending ? "checking" : granted ? "granted" : q.data?.status === "default" ? "not granted (default)" : q.data?.status}</span>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {ran && (
        <div className="rounded-lg border">
          <div className="border-b bg-muted px-3 py-2 text-xs font-semibold uppercase tracking-wide">What just ran</div>
          <pre className="overflow-x-auto p-3 text-xs">{ran.join("\n")}</pre>
        </div>
      )}
      {q.isPending || q.isFetching || busy === "live" ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Reading as both partners through the partner engine. This takes 20 to 40 seconds the first time.</p>
          <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-[260px]" /><Skeleton className="h-[260px]" /></div>
        </div>
      ) : q.isError ? (
        <p className="text-sm text-destructive">{q.error.message}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <PartnerColumn title="Partner A" role="PARTNER_READER" view={q.data!.a} note="An external analytics partner: birth dates are hidden." />
          <PartnerColumn title="Partner B: a research collaborator" role="PARTNER_COLLAB" view={q.data!.b} note="Same masking policy, different role: it sees the birth year only." />
        </div>
      )}
      <p className="text-xs text-muted-foreground">Both columns are read by the partner engine, each with its own token{q.data?.readAt ? `, last read ${new Date(q.data.readAt).toLocaleTimeString()}` : ""}. The view is kept until Grant or Reset changes it; press Re-read live to read again. The grant changes only partner B's role; the policies and partner A are not touched.</p>
    </div>
  )
}

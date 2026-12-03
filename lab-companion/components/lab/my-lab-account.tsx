"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ExternalLink, Loader2, ShieldCheck, Undo2, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { openSnowsightWindow } from "@/components/snowsight-button"

type Defaults = { eligible: boolean; attendee?: boolean; facilitator?: boolean; can_restore?: boolean; default_role?: string; user?: string; snowsight?: string | null }

/**
 * Self-installed accounts (a trial, one person): whoever installed the lab is the facilitator (default role HOL_ADMIN,
 * secondary roles ALL, so the apps open and ACCOUNTADMIN still works in Snowsight). They can sign in as an attendee
 * (HOL_PARTICIPANT, no secondary roles) and back. Hidden on DataOps events.
 */
export function MyLabAccount() {
  const qc = useQueryClient()
  const status = useQuery<Defaults>({
    queryKey: ["my-defaults"],
    queryFn: async () => {
      const r = await fetch("/api/my-defaults")
      return r.ok ? r.json() : { eligible: false }
    },
  })
  const change = useMutation({
    mutationFn: async (action: "facilitator" | "attendee" | "restore") => {
      const r = await fetch("/api/my-defaults", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) })
      const body = await r.json()
      if (!r.ok) throw new Error(body.error ?? "Couldn't change your defaults")
      return body as Defaults
    },
    onSuccess: (body) => qc.setQueryData(["my-defaults"], body),
  })

  const d = status.data
  if (!d?.eligible) return null
  const signIn = d.snowsight && (
    <Button asChild size="sm" variant="outline">
      <a href={d.snowsight} target="_blank" rel="noreferrer" onClick={(e) => openSnowsightWindow(e, d.snowsight!)}><ExternalLink className="h-3.5 w-3.5" />Open Snowsight</a>
    </Button>
  )

  const busy = change.isPending
  const spin = busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />
  const toAttendee = <Button size="sm" onClick={() => change.mutate("attendee")} disabled={busy}>{spin}Make me an attendee</Button>
  const toFacilitator = (
    <Button size="sm" variant={d.attendee ? "default" : "outline"} onClick={() => change.mutate("facilitator")} disabled={busy}>
      {spin || <ShieldCheck className="h-3.5 w-3.5" />}Back to facilitator
    </Button>
  )
  const restore = d.can_restore && (
    <Button size="sm" variant="ghost" onClick={() => change.mutate("restore")} disabled={busy}>
      {spin || <Undo2 className="h-3.5 w-3.5" />}Switch back to my old defaults
    </Button>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><UserRound className="h-4 w-4" />Do the lab as yourself</CardTitle>
        <CardDescription>
          {d.attendee
            ? `${d.user} signs in as a lab attendee (HOL_PARTICIPANT), so masking and ownership work as they do for attendees.`
            : d.facilitator
              ? `${d.user} signs in as the facilitator (HOL_ADMIN, with your other roles on, ACCOUNTADMIN included). Attendees use HOL_PARTICIPANT, so masking and ownership look different for you.`
              : `${d.user} signs in as ${d.default_role ?? "another role"}. Attendees use HOL_PARTICIPANT, so some modules (masking, ownership) won't look the same for you.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {d.attendee ? (
          <>
            <ol className="list-decimal space-y-1 pl-5">
              <li>In Snowsight, switch role to <span className="font-semibold">HOL_PARTICIPANT</span> (your name at the bottom left &gt; <span className="font-semibold">Switch role</span>). Snowsight keeps the role you last picked, not your default.</li>
              <li>In each worksheet and notebook, check the role at the top is HOL_PARTICIPANT too.</li>
              <li>For admin work, switch back to <span className="font-semibold">ACCOUNTADMIN</span>. You still have it.</li>
            </ol>
            <div className="flex flex-wrap gap-2">{toFacilitator}{signIn}{restore}</div>
          </>
        ) : (
          <>
            <p>
              To see the lab exactly as an attendee does, this sets your default role to HOL_PARTICIPANT, your warehouse to PHARMA_WH and turns off secondary roles.
              You keep every role you have, and you can switch back here.
            </p>
            <div className="flex flex-wrap gap-2">{toAttendee}{!d.facilitator && toFacilitator}{signIn}{restore}</div>
          </>
        )}
        {change.isError && <p className="text-xs text-destructive">{change.error.message}</p>}
      </CardContent>
    </Card>
  )
}

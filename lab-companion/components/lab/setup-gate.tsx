"use client"

import type React from "react"
import { usePathname } from "next/navigation"
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { partnerBusy, useSetupStatus } from "@/components/lab/setup-progress"
import { DEMO_ENABLED, MODEL_CODES } from "@/lib/pack"

// what keeps building after the lab opens: the executive demo and any reference models (lib/pack.ts)
const LATER = [DEMO_ENABLED && "the executive demo", MODEL_CODES.length > 0 && `the ${MODEL_CODES.join(" and ")} reference models`].filter(Boolean)
const AFTER = LATER.length ? `${LATER.join(" and ")} ${LATER.length > 1 ? "carry" : "carries"} on building after that.` : ""

/**
 * Covers the app while the account's background lab setup (LAB.PROVISION_LAB) runs, so attendees
 * don't start a module before its data exists. Opens when the lab part is READY (the executive demo and
 * reference models carry on building after it: see setup-progress.tsx), and on accounts set up the older way.
 */
export function SetupGate({ children }: { children: React.ReactNode }) {
  const facilitator = usePathname()?.startsWith("/facilitator") ?? false
  const status = useSetupStatus()
  const summary = status.data?.summary
  const labReady = !summary || summary.STATUS === "READY" || summary.STATUS === "NOT_STARTED"
  // the partner side holds the screen while it starts; if it fails, the lab opens with a banner instead
  if (facilitator || !summary || (labReady && !partnerBusy(summary))) return <>{children}</>

  const failed = summary.STATUS === "FAILED"
  const partner = (summary.PARTNER_STEP_TOTAL ?? 0) > 0
  const total = summary.STEP_TOTAL + (summary.PARTNER_STEP_TOTAL ?? 0)
  const done = summary.STEPS_DONE + (summary.PARTNER_STEPS_DONE ?? 0)
  const pct = total ? Math.round((100 * done) / total) : 0
  const steps = status.data?.steps.filter((s) => !s.PART || s.PART === "Lab" || s.PART === "Partner side") ?? []
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <Card>
        <CardHeader>
          <CardTitle>{failed ? "Lab setup stopped" : "Setting up your lab"}</CardTitle>
          <CardDescription>
            {failed
              ? "A setup step failed. Ask your facilitator: they can see the error below and restart the setup."
              : labReady
                ? `The lab data is in. Your account is now starting the partner's Spark engine and JupyterLab (about 10 minutes): their images come from GitHub, then both services start. This page opens the lab when they're running. You can also follow it in Snowsight with SELECT * FROM PHARMA_HOL.LAB.SETUP_STATUS.`
              : summary.STEP_TOTAL === 0
                ? `Your account is starting to build the lab data and packs inside Snowflake. This page opens the lab when they're in; ${AFTER} You can also follow it in Snowsight with SELECT * FROM PHARMA_HOL.LAB.SETUP_STATUS.`
                : `Your account is building the lab data and packs inside Snowflake (${done} of ${total} steps${partner ? ", the partner engine and JupyterLab included" : ""}). This page opens the lab when they're in; ${AFTER} You can also follow it in Snowsight with SELECT * FROM PHARMA_HOL.LAB.SETUP_STATUS.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full transition-all", failed ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
          </div>
          <ol className="space-y-1.5 text-sm">
            {steps.map((s) => (
              <li key={`${s.PART ?? "Lab"}-${s.STEP_NO}`} className={cn("flex items-center gap-2", s.STATUS === "PENDING" && "text-muted-foreground")}>
                {s.STATUS === "DONE" ? <CheckCircle2 className="size-4 text-green-600" />
                  : s.STATUS === "RUNNING" ? <Loader2 className="size-4 animate-spin" />
                  : s.STATUS === "FAILED" ? <XCircle className="size-4 text-destructive" />
                  : <Circle className="size-4" />}
                <span className="flex-1">{s.STEP_NAME}</span>
                {s.MINUTES != null && s.STATUS !== "PENDING" ? <span className="text-xs text-muted-foreground">{s.MINUTES} min</span> : null}
              </li>
            ))}
          </ol>
          {failed && summary.ERROR_MESSAGE ? (
            <p className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">{summary.ERROR_MESSAGE}</p>
          ) : null}
        </CardContent>
      </Card>
    </main>
  )
}

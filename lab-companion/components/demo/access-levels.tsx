"use client"

// Onboarding grants against an approved request: the two levels of access a partner can have, on the same identity.
import { useQuery } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import type { Who } from "@/components/lab/partner-shared"

/** Whether the partner can read the research tables: partner A always can; partner B only once it is onboarded. */
export function useTableAccess(who: Who) {
  const q = useQuery<{ status: string }>({
    queryKey: ["demo", "partner-b-status"],
    enabled: who === "b",
    queryFn: async () => { const r = await fetch("/api/demo/partner-b?view=status"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j },
  })
  if (who === "a") return { ready: true, granted: true }
  return { ready: !q.isPending, granted: q.data?.status === "granted" }
}

export function NotOnboarded({ what }: { what: string }) {
  return (
    <div className="rounded-lg border border-amber-500/50 bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
      <p className="font-semibold">Partner B isn&apos;t onboarded to the tables yet</p>
      <p className="text-muted-foreground">
        It has a service user, a token and a role, but no table grants, so {what}. Grant it access in the Onboard stage
        (Add a second partner), or use a request: an approved answer works without any table grants.
      </p>
    </div>
  )
}

const ROWS: [string, string, string][] = [
  ["What it is", "Standing access to the research tables", "One answer to one question"],
  ["Who decides", "The data owner, up front", "A steward, per question, after the rules run"],
  ["What the partner reads", "Record-level rows, with masking and row access applied", "One aggregated table; every group has at least 5 subjects"],
  ["Lasts", "Until the grant is revoked", "Until the steward's expiry date, or revoked sooner"],
  ["Suits", "A trusted collaborator or CRO working on the data", "An analytics partner, or a one-off question"],
]

/** Both need the same identity: the service user, the token and the role. */
export function AccessLevels({ highlight }: { highlight?: "grants" | "request" }) {
  const col = (k: "grants" | "request") => cn("px-3 py-2 align-top", highlight === k && "bg-primary/10 font-medium")
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Two levels of access, on the same partner identity</p>
      <p className="text-sm text-muted-foreground">
        Every partner is onboarded with a service user, a token and a role first: that is how its engine reaches the catalogue at all.
        On top of that identity it gets one or both of these.
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium" />
              <th className={cn("px-3 py-2 text-left font-medium", highlight === "grants" && "bg-primary/10")}>Table grants (Onboard)</th>
              <th className={cn("px-3 py-2 text-left font-medium", highlight === "request" && "bg-primary/10")}>Approved request (Request)</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([k, g, r]) => (
              <tr key={k} className="border-t">
                <td className="px-3 py-2 align-top text-muted-foreground">{k}</td>
                <td className={col("grants")}>{g}</td>
                <td className={col("request")}>{r}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">In this demo partner A has both. Partner B starts with the identity only: it can get an approved answer before it is granted any tables.</p>
    </div>
  )
}

"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ArrowRight, Beaker } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { AREAS } from "@/lib/pack"

type Pack = { pack: string; installed: boolean; appUrl: string | null; builtBy: string | null }
const ICON: Record<string, typeof Beaker> = { RESEARCH: Beaker, PROCUREMENT: Beaker }

/** Legacy optional-pack component; the focused home page uses roles, use cases and leaders instead. */
export function AreaHome({ moduleCodes }: { moduleCodes: string[] }) {
  const packs = useQuery<{ packs: Pack[] }>({
    queryKey: ["packs"],
    queryFn: async () => (await fetch("/api/packs")).json(),
    staleTime: 60_000,
  })
  const status = (id: string) => packs.data?.packs.find((p) => p.pack === id)
  const loaded = new Set(moduleCodes)

  return (
    <section aria-labelledby="areas-heading" className="space-y-3">
      <div>
        <h2 id="areas-heading" className="text-lg">Business areas</h2>
        <p className="text-sm text-muted-foreground">
          One company, one platform. NOVA-202 shared with research partners is the study the clinical team runs and the product finance costs.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {AREAS.map((a) => {
          const Icon = ICON[a.pack] ?? Beaker
          const s = status(a.pack)
          const soon = a.modules.length === 0 && !a.source
          const mods = a.modules.filter((m) => loaded.has(m))
          return (
            <Card key={a.pack} className={soon ? "opacity-70" : undefined}>
              <CardContent className="flex h-full flex-col gap-3 pt-5">
                <div className="flex items-start justify-between gap-2">
                  <Icon className="h-5 w-5 text-primary" aria-hidden />
                  {soon ? <Badge variant="outline">Coming soon</Badge>
                    : s?.installed ? <Badge>Built here</Badge>
                    : packs.isSuccess ? <Badge variant="outline">Not built yet</Badge> : null}
                </div>
                <div>
                  <h3 className="text-sm font-semibold">{a.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{a.blurb}</p>
                </div>
                {mods.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {mods.map((m) => (
                      <Link key={m} href={`/module/${m}`} className="rounded border px-1.5 py-0.5 font-mono text-[11px] hover:bg-muted">{m}</Link>
                    ))}
                  </div>
                )}
                <div className="mt-auto space-y-1 text-xs">
                  {a.source && !s?.installed && (
                    <p className="text-muted-foreground">
                      Source in <code>{a.source}</code>. Build it with the <code>pharma-lab-build</code> skill.
                    </p>
                  )}
                  {a.pack === "RESEARCH" && (
                    <a href="#pathways" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                      Choose a pathway <ArrowRight className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

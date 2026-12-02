import { ArrowDown, ArrowRight, ArrowLeftRight } from "lucide-react"
import type { ReactNode } from "react"
import { ModuleChips } from "@/components/lab/architecture"
import { cn } from "@/lib/utils"
import type { Platform } from "@/lib/content"

type Box = { name: string; detail?: string; modules?: string[] }

function Tile({ b, tone = "default" }: { b: Box; tone?: "default" | "ice" | "gov" }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-md border p-2.5 shadow-sm",
        tone === "ice" && "border-[var(--sf-blue)]/60 bg-[var(--sf-blue)]/10",
        tone === "gov" && "border-white/30 bg-white/10 text-white",
        tone === "default" && "bg-card",
      )}
    >
      <div className="text-xs font-semibold leading-tight">{b.name}</div>
      {b.detail && (
        <div className={cn("text-[11px] leading-snug", tone === "gov" ? "text-white/80" : "text-muted-foreground")}>{b.detail}</div>
      )}
      {b.modules && <ModuleChips codes={b.modules} inverse={tone === "gov"} />}
    </div>
  )
}

function Layer({ title, note, children, cols = "sm:grid-cols-2 lg:grid-cols-4" }: { title: string; note: string; children: ReactNode; cols?: string }) {
  return (
    <div className="rounded-lg bg-[var(--sf-mid-blue)]/5 p-3 dark:bg-white/5">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <span className="font-heading text-xs font-black uppercase tracking-wide text-[var(--sf-mid-blue)] dark:text-[var(--sf-star-blue)]">{title}</span>
        <span className="text-[11px] text-muted-foreground">{note}</span>
      </div>
      <div className={cn("grid gap-2", cols)}>{children}</div>
    </div>
  )
}

function Side({ title, note, items, align }: { title: string; note: string; items: Box[]; align: "left" | "right" }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      <div>
        <div className="font-heading text-xs font-black uppercase tracking-wide text-[var(--sf-mid-blue)] dark:text-[var(--sf-star-blue)]">{title}</div>
        <div className="text-[11px] text-muted-foreground">{note}</div>
      </div>
      {items.map((b) => <Tile key={b.name} b={b} />)}
      <div className="mt-auto hidden justify-center text-primary lg:flex" aria-hidden>
        {align === "left" ? <ArrowRight className="h-5 w-5" /> : <ArrowLeftRight className="h-5 w-5" />}
      </div>
    </div>
  )
}

/** The layered platform view. Content comes from the `platform` block in core/architecture.json. */
export function PlatformDiagram({ platform }: { platform: Platform }) {
  const p = platform
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {p.users.map((b) => <Tile key={b.name} b={b} />)}
      </div>
      <ArrowDown className="mx-auto h-5 w-5 text-primary" aria-hidden />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)_minmax(0,1fr)]">
        <Side align="left" title={p.sources.title} note={p.sources.note} items={p.sources.items} />

        <div className="rounded-xl border-2 border-[var(--sf-blue)] p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-heading text-sm font-black uppercase tracking-wide text-[var(--sf-mid-blue)] dark:text-[var(--sf-star-blue)]">Snowflake AI Data Cloud</span>
            <span className="text-[11px] text-muted-foreground">One governed platform: data, compute and AI together</span>
          </div>
          <div className="space-y-2">
            {p.layers.map((l) => (
              <Layer key={l.title} title={l.title} note={l.note}>
                {l.items.map((b, i) => <Tile key={b.name} b={b} tone={i < (l.ice ?? 0) ? "ice" : "default"} />)}
              </Layer>
            ))}
          </div>
          <div className="mt-3 rounded-lg bg-[var(--sf-mid-blue)] p-3 text-white">
            <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
              <span className="font-heading text-xs font-black uppercase tracking-wide">Snowflake Horizon Catalog</span>
              <span className="text-[11px] text-white/80">{p.horizon.note}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{p.horizon.items.map((b) => <Tile key={b.name} b={b} tone="gov" />)}</div>
          </div>
        </div>

        <Side align="right" title={p.ecosystem.title} note={p.ecosystem.note} items={p.ecosystem.items} />
      </div>
    </div>
  )
}

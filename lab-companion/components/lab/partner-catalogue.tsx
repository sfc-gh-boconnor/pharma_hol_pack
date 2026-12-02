"use client"

// What a partner can discover from Horizon before reading anything: the catalogue's own metadata, per partner role.
import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronDown, ChevronRight, Lock, Table2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { NOT_INSTALLED, partnerGet, type Who } from "@/components/lab/partner-shared"

type Entry = {
  name: string
  description: string | null
  status: number | null
  columns: { name: string; type: string; required: boolean; doc: string | null }[]
  format: number | null
  partitioned: boolean
  lastUpdated: string | null
  records: number | null
  files: number | null
  bytes: number | null
  scanPlanning: string
  credentialsVended: boolean
}

const size = (b: number | null) => (b == null ? "-" : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`)
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-")

function Row({ t }: { t: Entry }) {
  const [open, setOpen] = React.useState(false)
  const governed = t.scanPlanning === "server"
  return (
    <>
      <tr className="cursor-pointer border-t align-top hover:bg-muted/50" onClick={() => setOpen(!open)}>
        <td className="py-2 pr-2">{open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</td>
        <td className="py-2 pr-3">
          <div className="font-mono text-xs font-semibold">RAW_DATA.{t.name}</div>
          {t.description && <div className="mt-0.5 max-w-md text-xs text-muted-foreground">{t.description}</div>}
        </td>
        <td className="pr-3">{t.columns.length}</td>
        <td className="pr-3">{t.records?.toLocaleString("en-GB") ?? "-"}</td>
        <td className="pr-3">{t.files ?? "-"} / {size(t.bytes)}</td>
        <td className="pr-3 whitespace-nowrap">{when(t.lastUpdated)}</td>
        <td>
          {governed
            ? <Badge variant="outline" className="gap-1"><Lock className="size-3" /> Policies apply</Badge>
            : <Badge variant="secondary">Direct read</Badge>}
        </td>
      </tr>
      {open && (
        <tr className="bg-muted/30">
          <td />
          <td colSpan={6} className="space-y-2 py-3 pr-3 text-sm">
            <p className="text-muted-foreground">
              Iceberg v{t.format ?? "?"}, {t.partitioned ? "partitioned" : "not partitioned"}.{" "}
              {governed
                ? "The catalogue gives out no storage access to this table's files and asks the engine to use server-side scan planning: Snowflake applies the policies for the partner's role, then the engine reads the filtered result."
                : t.credentialsVended
                  ? "The catalogue would give the engine short-lived storage access to read this table's files directly."
                  : "No storage access is offered in this metadata call."}
            </p>
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground"><tr><th className="py-1 pr-3">Column</th><th className="pr-3">Type</th><th>Description</th></tr></thead>
              <tbody>
                {t.columns.map((c) => (
                  <tr key={c.name} className="border-t align-top">
                    <td className="py-1 pr-3 font-mono">{c.name}</td>
                    <td className="pr-3 font-mono text-muted-foreground">{c.type}</td>
                    <td>{c.doc ?? <span className="text-muted-foreground">No description</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-muted-foreground">Descriptions come from Snowflake comments on the table and its columns; Horizon sends them in the Iceberg metadata (the table&apos;s <code>comment</code> property and each column&apos;s <code>doc</code>), so the partner&apos;s engine gets them too.</p>
          </td>
        </tr>
      )}
    </>
  )
}

/** The partner's view of the catalogue: one loadTable call per table, nothing read. */
export function PartnerCatalogue({ who, title = "What this partner can discover" }: { who: Who; title?: string }) {
  const q = useQuery<{ namespace: string; tables: Entry[] }>({ queryKey: ["partner", "catalogue", who], queryFn: () => partnerGet({ op: "catalogue", who }), staleTime: 60_000 })
  const governed = q.data?.tables.filter((t) => t.scanPlanning === "server").length ?? 0
  const rows = q.data?.tables.reduce((n, t) => n + (t.records ?? 0), 0) ?? 0
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Table2 className="size-5" /> {title}</CardTitle>
        <CardDescription>
          Straight from Horizon&apos;s Iceberg REST API, as the partner&apos;s engine sees it: the tables its role can see, what each one means,
          their columns, size and freshness, and whether policies apply. This is metadata only; no rows are read and no data leaves Snowflake.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {q.isPending ? <Skeleton className="h-48" /> : q.isError ? (
          <p className="text-destructive">{/does not exist|not authorized|Unknown function/i.test(q.error.message) ? NOT_INSTALLED : q.error.message}</p>
        ) : !q.data.tables.length ? (
          <p className="text-muted-foreground">This role can&apos;t see any tables yet. It has an identity but no grants: onboard it first.</p>
        ) : (
          <>
            <p className="text-muted-foreground">
              {q.data.tables.length} tables, {rows.toLocaleString("en-GB")} rows in all, {governed} with policies. Click a table for its columns and what they mean.
            </p>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full">
                <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                  <tr><th className="w-6" /><th className="py-2 pr-3">Table</th><th className="pr-3">Columns</th><th className="pr-3">Rows</th><th className="pr-3">Files / size</th><th className="pr-3">Last updated</th><th>Access</th></tr>
                </thead>
                <tbody>{q.data.tables.map((t) => <Row key={t.name} t={t} />)}</tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Row counts and sizes come from each table&apos;s current Iceberg snapshot, so they describe the whole table, not what the role&apos;s policies would let it read.</p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

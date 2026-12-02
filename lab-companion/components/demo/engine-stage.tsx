"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PARTNERS, PyIcebergPanel, ResultTable, SparkQuery, partnerPost, usePartnerStatus, type Table, type Who } from "@/components/lab/partner-shared"
import { NotOnboarded, useTableAccess } from "@/components/demo/access-levels"

const COMPARE = "SELECT USUBJID, SEX, BIRTH_DATE FROM RAW_DATA.DM ORDER BY USUBJID LIMIT 5"

function Diagram() {
  const box = "rounded-lg border bg-card px-3 py-2 text-center text-sm"
  const arrow = <span className="text-muted-foreground" aria-hidden>→</span>
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className={box}><div className="font-semibold">The partner&apos;s Spark</div><div className="text-xs text-muted-foreground">on-premises, another cloud or a data platform</div></div>
      {arrow}
      <div className={box}><div className="font-semibold">Snowflake Horizon Catalog</div><div className="text-xs text-muted-foreground">Iceberg REST API at /polaris/api/catalog: token, role, policies</div></div>
      {arrow}
      <div className={box}><div className="font-semibold">Iceberg tables</div><div className="text-xs text-muted-foreground">files in storage, short-lived credentials per table</div></div>
    </div>
  )
}

/** The settings a partner puts in their own Spark, taken from the running engine. */
function ConnectionCard({ who }: { who: Who }) {
  const status = usePartnerStatus()
  const partner = PARTNERS.find((p) => p.id === who)!
  if (status.isPending) return <Skeleton className="h-40" />
  if (status.isError || !status.data) return <p className="text-sm text-destructive">{status.error?.message}</p>
  const c = status.data.catalog
  const conf = [
    "spark.sql.catalog.pharma = org.apache.iceberg.spark.SparkCatalog",
    "spark.sql.catalog.pharma.type = rest",
    `spark.sql.catalog.pharma.uri = ${c.uri}`,
    `spark.sql.catalog.pharma.warehouse = ${c.warehouse}`,
    `spark.sql.catalog.pharma.scope = session:role:${partner.role}`,
    "spark.sql.catalog.pharma.credential = <the partner's token, kept in their own secret store>",
    "spark.sql.catalog.pharma.header.X-Iceberg-Access-Delegation = vended-credentials",
  ].join("\n")
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <p className="text-sm font-semibold">What {partner.label.split(":")[0]} puts in its own Spark</p>
      <p className="text-sm text-muted-foreground">The Apache Iceberg Spark runtime, these settings and a token. Spark swaps the token at <code>{c.token_endpoint}</code>. No Snowflake driver, no Snowflake login and no copy of the data: Spark talks only to Snowflake Horizon Catalog through its Iceberg REST API (the address ends /polaris/api/catalog because Apache Polaris is built into Horizon Catalog).</p>
      <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{conf}</pre>
    </div>
  )
}

// Where the stand-in engine runs (share-demo/sql/02_network_pool_egress.sql, 03_services.sql). A real partner's would be their own cluster.
const HOST = [
  ["Service", "PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE"],
  ["Compute pool", "PHARMA_PARTNER_POOL (CPU_X64_M, one node)"],
  ["Image", "python:3.11 with PySpark and PyIceberg"],
]

function EngineInfo() {
  const status = usePartnerStatus()
  const [all, setAll] = React.useState(false)
  if (status.isPending) return <Skeleton className="h-32" />
  if (status.isError || !status.data) return null
  const s = status.data
  const rows: [string, React.ReactNode][] = [
    ["Engine", `Apache Spark ${s.spark_version ?? "-"}`],
    ["Cluster", s.mode ?? "-"],
    ["Driver memory", s.driver_memory ?? "-"],
    ["Iceberg runtime", s.iceberg_runtime ? `iceberg-spark-runtime ${s.iceberg_runtime}` : "-"],
    ["Session", s.app_id ? `${s.state}, application ${s.app_id}, up ${Math.round((s.uptime_s ?? 0) / 60)} min` : `${s.state} (starts on the first query)`],
    ["Parallelism", s.default_parallelism != null ? `${s.default_parallelism} tasks, ${s.active_jobs ?? 0} jobs running` : "-"],
    ...HOST.map(([k, v]) => [k, v] as [string, React.ReactNode]),
  ]
  const settings = Object.entries(s.settings ?? {}).filter(([k]) => all || k.startsWith("spark.sql.catalog") || ["spark.master", "spark.app.name", "spark.driver.memory", "spark.sql.extensions"].includes(k))
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-semibold">The engine you are connected to</p>
      <p className="text-sm text-muted-foreground">Live from the running engine. In this demo it is a single-node Spark in a container; a partner would point the same settings at their own cluster.</p>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
        {rows.map(([k, v]) => <React.Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-mono text-xs leading-5">{v}</dd></React.Fragment>)}
      </dl>
      {settings.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between"><p className="text-xs font-semibold text-muted-foreground">The Spark session&apos;s settings (tokens and secrets left out)</p><Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Catalogue settings only" : "Show all"}</Button></div>
          <pre className="max-h-64 overflow-auto rounded bg-muted p-2 text-xs">{settings.map(([k, v]) => `${k} = ${v}`).join("\n")}</pre>
        </div>
      )}
    </div>
  )
}

function SideBySide() {
  const b = useTableAccess("b")
  const [res, setRes] = React.useState<Record<Who, Table | null>>({ a: null, b: null })
  const [busy, setBusy] = React.useState(false)
  async function run() {
    setBusy(true)
    // the engine runs one Spark query at a time
    const a = await partnerPost({ kind: "sql", who: "a", sql: COMPARE })
    const b = await partnerPost({ kind: "sql", who: "b", sql: COMPARE })
    setRes({ a, b })
    setBusy(false)
  }
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Same query, two partners</p>
          <p className="text-sm text-muted-foreground">The masking policy on the birth date checks the role in the token: partner A sees nothing, partner B the birth year.</p>
        </div>
        <Button onClick={run} disabled={busy}>{busy ? "Running in Spark..." : "Run as A and B"}</Button>
      </div>
      <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{COMPARE}</pre>
      <div className="grid gap-3 lg:grid-cols-2">
        {PARTNERS.map((p) => <div key={p.id} className="space-y-1"><p className="text-xs font-semibold">{p.label}</p>{res[p.id] ? <ResultTable t={res[p.id]} /> : <p className="text-xs text-muted-foreground">Not run yet.</p>}</div>)}
      </div>
      {b.ready && !b.granted ? <p className="text-xs text-muted-foreground">Partner B isn&apos;t onboarded to the tables yet, so its side will be refused: grant it access in the Onboard stage to see the birth year.</p> : null}
    </div>
  )
}

/** Engine: the partner's Spark as an external engine, connected only through the Iceberg REST catalogue. */
export function EngineStage({ who }: { who: Who }) {
  const access = useTableAccess(who)
  return (
    <div className="space-y-4">
      <Diagram />
      <EngineInfo />
      <ConnectionCard who={who} />
      <SideBySide />
      {access.ready && !access.granted ? <NotOnboarded what="Spark and PyIceberg see no research tables for it" /> : (
        <>
          <SparkQuery key={`spark-${who}`} who={who} title="Try your own query in the partner's Spark" />
          <PyIcebergPanel key={`py-${who}`} who={who} />
        </>
      )}
    </div>
  )
}

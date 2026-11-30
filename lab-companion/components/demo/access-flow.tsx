"use client"

import { useQuery } from "@tanstack/react-query"

type Token = { days: number; expires: string } | null
type Status = { status: string; tokens: { a: Token; b: Token } }

const COLS = [
  { x: 10, w: 170, label: "1. Token" },
  { x: 200, w: 170, label: "2. User" },
  { x: 390, w: 170, label: "3. Role" },
  { x: 580, w: 210, label: "4. Grants and policies" },
  { x: 810, w: 180, label: "5. What the engine gets" },
]

function Box({ col, y, lines, muted = false }: { col: number; y: number; lines: string[]; muted?: boolean }) {
  const c = COLS[col]
  return (
    <g>
      <rect x={c.x} y={y} width={c.w} height={96} rx={8} className={muted ? "fill-muted stroke-muted-foreground/40" : "fill-card stroke-primary"} strokeWidth={1.5} strokeDasharray={muted ? "6 4" : undefined} />
      {lines.map((t, i) => (
        <text key={i} x={c.x + c.w / 2} y={y + 26 + i * 19} textAnchor="middle" className={i === 0 ? "fill-foreground text-[13px] font-semibold" : "fill-muted-foreground text-[11px]"}>{t}</text>
      ))}
    </g>
  )
}

function Arrows({ y }: { y: number }) {
  return (
    <g>
      {COLS.slice(0, -1).map((c, i) => (
        <line key={i} x1={c.x + c.w} y1={y + 48} x2={COLS[i + 1].x - 4} y2={y + 48} className="stroke-primary" strokeWidth={1.8} markerEnd="url(#flowHead)" />
      ))}
    </g>
  )
}

/** The executive demo's "How access works": token, user, role, grants and policies, then what the engine gets, for both partners. */
export function AccessFlow() {
  const q = useQuery<Status>({
    queryKey: ["demo", "partner-b-status"],
    queryFn: async () => { const r = await fetch("/api/demo/partner-b?view=status"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Failed"); return j },
  })
  const granted = q.data?.status === "granted"
  const tok = (t: Token | undefined) => (t ? [`${t.days}-day lifetime`, `expires ${t.expires}`] : ["lifetime set at issue", ""])
  const yA = 46
  const yB = 196
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border p-3">
        <svg viewBox="0 0 1000 310" className="h-auto w-full min-w-[720px]" role="img" aria-label="How a partner's token, user and role decide what the partner engine receives">
          <defs>
            <marker id="flowHead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" className="fill-primary" /></marker>
          </defs>
          {COLS.map((c) => <text key={c.label} x={c.x + c.w / 2} y={24} textAnchor="middle" className="fill-primary text-[12px] font-semibold">{c.label}</text>)}

          <Arrows y={yA} />
          <Box col={0} y={yA} lines={["Partner A token", ...tok(q.data?.tokens.a)]} />
          <Box col={1} y={yA} lines={["PARTNER_SVC", "service user", "no Snowflake login"]} />
          <Box col={2} y={yA} lines={["PARTNER_READER", "the token's role,", "fixed when issued"]} />
          <Box col={3} y={yA} lines={["SELECT on 7 tables", "birth date: hidden", "biosamples: consented only"]} />
          <Box col={4} y={yA} lines={["Birth date NULL", "consented biosamples", "same Iceberg tables"]} />

          <Arrows y={yB} />
          <Box col={0} y={yB} lines={["Partner B token", ...tok(q.data?.tokens.b)]} />
          <Box col={1} y={yB} lines={["PARTNER_COLLAB_SVC", "service user", "no Snowflake login"]} />
          <Box col={2} y={yB} lines={["PARTNER_COLLAB", "the token's role,", "fixed when issued"]} />
          <Box col={3} y={yB} muted={!granted} lines={granted ? ["SELECT on 7 tables", "birth date: year only", "biosamples: consented only"] : ["No table grants yet", "same policies apply", "once it is granted"]} />
          <Box col={4} y={yB} muted={!granted} lines={granted ? ["Birth year only", "consented biosamples", "same Iceberg tables"] : ["Nothing visible", "the catalogue lists", "no tables"]} />
        </svg>
      </div>
      <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
        <li><span className="font-medium text-foreground">The token carries one role.</span> It is set when the token is issued and can't change; the token also has a fixed expiry date.</li>
        <li><span className="font-medium text-foreground">The role decides the tables.</span> Grants to the role control which tables a partner can see at all.</li>
        <li><span className="font-medium text-foreground">The policies are written once.</span> Masking and consent rules sit on the tables and check the role, whichever engine asks.</li>
      </ul>
    </div>
  )
}

/**
 * /api/requests - partner data requests, the steward's side (setup/03b_data_requests.sql).
 *   GET                                    every request, newest first
 *   POST {action: "log", partner, question}             log a phone request
 *   POST {action: "approve", id, days, reason?}          create the partner's dynamic Iceberg table
 *   POST {action: "reject" | "revoke", id, reason}
 * Only the fixed procedures run; the question text is passed as a bind, never as SQL.
 */
import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

const PARTNERS = new Set(["PARTNER_READER", "PARTNER_COLLAB"])
const LIST = `SELECT r.REQUEST_ID, r.PARTNER_ROLE, q.PARTNER_LABEL, r.CHANNEL, r.QUESTION, r.LOGGED_BY,
    TO_VARCHAR(r.SUBMITTED_AT, 'YYYY-MM-DD HH24:MI') AS SUBMITTED_AT, r.SPEC, r.FINAL_BREAKDOWNS, r.AGE_LEVEL, r.RULE_NOTES,
    r.SMALLEST_GROUP, r.GROUPS_RETURNED, r.PREVIEW, r.STATUS, r.TABLE_NAME, r.DECIDED_BY,
    TO_VARCHAR(r.DECIDED_AT, 'YYYY-MM-DD HH24:MI') AS DECIDED_AT, r.DECISION_REASON, r.DAYS,
    TO_VARCHAR(r.EXPIRES_AT, 'YYYY-MM-DD HH24:MI') AS EXPIRES_AT, q.MAX_DAYS
  FROM PHARMA_HOL.LAB.DATA_REQUESTS r LEFT JOIN PHARMA_HOL.LAB.REQUEST_RULES q ON q.PARTNER_ROLE = r.PARTNER_ROLE
  ORDER BY r.REQUEST_ID DESC LIMIT 100`

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v)

export async function GET() {
  try {
    const rows = await querySnowflake(LIST)
    return Response.json(rows.map((r) => ({ ...r, SPEC: parse(r.SPEC), FINAL_BREAKDOWNS: parse(r.FINAL_BREAKDOWNS), RULE_NOTES: parse(r.RULE_NOTES), PREVIEW: parse(r.PREVIEW) })))
  } catch (e) {
    const msg = String(e)
    const missing = /does not exist or not authorized/i.test(msg)
    return Response.json({ error: missing ? "Partner data requests aren't set up in this account yet (setup/03b_data_requests.sql)." : msg.slice(0, 300) }, { status: missing ? 503 : 500 })
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string; partner?: string; question?: string; id?: number; days?: number; reason?: string }
  try {
    if (body.action === "log") {
      if (!body.partner || !PARTNERS.has(body.partner)) return Response.json({ error: "Choose a partner." }, { status: 400 })
      const question = String(body.question ?? "").trim().slice(0, 1000)
      if (question.length < 8) return Response.json({ error: "Write the question in a sentence or two." }, { status: 400 })
      const rows = await querySnowflake("CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(?, 'phone', ?)", { binds: [body.partner, question] })
      return Response.json(parse(Object.values(rows[0] ?? {})[0]))
    }
    if (body.action === "approve" || body.action === "reject" || body.action === "revoke") {
      const id = Number(body.id)
      if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Unknown request." }, { status: 400 })
      const days = body.action === "approve" ? Math.max(1, Math.min(30, Number(body.days) || 7)) : null
      const rows = await querySnowflake("CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(?, ?, ?, ?)", { binds: [id, body.action, days, String(body.reason ?? "").slice(0, 500)] })
      const result = parse(Object.values(rows[0] ?? {})[0]) as { error?: string }
      return Response.json(result, { status: result?.error ? 400 : 200 })
    }
    return Response.json({ error: "Unknown action." }, { status: 400 })
  } catch (e) {
    return Response.json({ error: String(e).slice(0, 300) }, { status: 500 })
  }
}

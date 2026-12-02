/**
 * /api/requests - partner data requests, the steward's side (setup/03b_data_requests.sql).
 *   GET                                    every request, newest first, with the partner rules: {requests, rules, studies}
 *   POST {action: "log", partner, question}             log a phone request
 *   POST {action: "approve", id, days, reason?}          create the partner's dynamic Iceberg table
 *   POST {action: "reject" | "revoke", id, reason}
 *   POST {action: "revise", id, measure, breakdowns, study}   steward rewrites the spec; the rules run again
 * Only the fixed procedures run; the question text is passed as a bind, never as SQL.
 * The signed-in user is passed as the steward (this app's own session is its service user). In a multi-user lab
 * each attendee sees their own phone requests and every request from the shared partner console.
 */
import { querySnowflake } from "@/lib/snowflake"
import { currentUser } from "@/lib/lab"
import { getLabMode } from "@/lib/lab-mode"

export const dynamic = "force-dynamic"

const PARTNERS = new Set(["PARTNER_READER", "PARTNER_COLLAB"])
const LIST = `SELECT r.REQUEST_ID, r.PARTNER_ROLE, q.PARTNER_LABEL, r.CHANNEL, r.QUESTION, r.LOGGED_BY,
    TO_VARCHAR(r.SUBMITTED_AT, 'YYYY-MM-DD HH24:MI') AS SUBMITTED_AT, r.SPEC, r.FINAL_BREAKDOWNS, r.AGE_LEVEL, r.RULE_NOTES,
    r.SMALLEST_GROUP, r.GROUPS_RETURNED, r.PREVIEW, r.STATUS, r.TABLE_NAME, r.DECIDED_BY, r.RULE_TRACE, r.REVISED_BY,
    r.KIND, r.GRANTED_HERE, a.TABLE_NAME AS REUSE_TABLE,
    TO_VARCHAR(r.DECIDED_AT, 'YYYY-MM-DD HH24:MI') AS DECIDED_AT, r.DECISION_REASON, r.DAYS,
    TO_VARCHAR(r.EXPIRES_AT, 'YYYY-MM-DD HH24:MI') AS EXPIRES_AT, q.MAX_DAYS
  FROM PHARMA_HOL.LAB.DATA_REQUESTS r LEFT JOIN PHARMA_HOL.LAB.REQUEST_RULES q ON q.PARTNER_ROLE = r.PARTNER_ROLE
  LEFT JOIN PHARMA_HOL.LAB.ANSWER_TABLES a ON a.SPEC_KEY = SHA2(r.BUILD_SQL, 256)
  WHERE ? IS NULL OR r.CHANNEL <> 'phone' OR r.LOGGED_BY = ?
  ORDER BY r.REQUEST_ID DESC LIMIT 100`

const RULES = `SELECT PARTNER_ROLE, PARTNER_LABEL, ALLOWED_MEASURES, ALLOWED_BREAKDOWNS, MIN_GROUP, MAX_DAYS, REGISTRY_MIN_GROUP, MAX_QUASI
  FROM PHARMA_HOL.LAB.REQUEST_RULES ORDER BY PARTNER_ROLE DESC`
const MEASURES = new Set(["subjects", "ae_events", "ae_subjects", "mean_alt", "consented_samples", "eligible_people", "recruited_vs_eligible", "subjects_with_condition"])
const BREAKDOWNS = new Set(["STUDY_ID", "ARM", "SEX", "AGE_BAND", "SITE_ID", "REGION", "IMD_QUINTILE", "ETHNIC_GROUP", "COMORBIDITY", "AESEV", "VISIT"])

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v)

export async function GET() {
  try {
    const mine = (await getLabMode()) === "MULTI" ? (await currentUser()).toUpperCase() : null
    const [rows, rules, studies] = await Promise.all([
      querySnowflake(LIST, { binds: [mine, mine] }), querySnowflake(RULES), querySnowflake("SELECT STUDY_ID FROM PHARMA_HOL.RAW_DATA.STUDY ORDER BY 1"),
    ])
    return Response.json({
      requests: rows.map((r) => ({ ...r, SPEC: parse(r.SPEC), FINAL_BREAKDOWNS: parse(r.FINAL_BREAKDOWNS), RULE_NOTES: parse(r.RULE_NOTES), PREVIEW: parse(r.PREVIEW), RULE_TRACE: parse(r.RULE_TRACE) })),
      rules: rules.map((r) => ({ ...r, ALLOWED_MEASURES: parse(r.ALLOWED_MEASURES), ALLOWED_BREAKDOWNS: parse(r.ALLOWED_BREAKDOWNS) })),
      studies: studies.map((r) => String(r.STUDY_ID)),
    })
  } catch (e) {
    const msg = String(e)
    const missing = /does not exist or not authorized/i.test(msg)
    return Response.json({ error: missing ? "Partner data requests aren't set up in this account yet (setup/03b_data_requests.sql)." : msg.slice(0, 300) }, { status: missing ? 503 : 500 })
  }
}

export async function POST(req: Request) {
  const steward = (await currentUser()).toUpperCase()
  const body = (await req.json().catch(() => ({}))) as { action?: string; partner?: string; question?: string; id?: number; days?: number; reason?: string; measure?: string; breakdowns?: string[]; study?: string }
  try {
    if (body.action === "log") {
      if (!body.partner || !PARTNERS.has(body.partner)) return Response.json({ error: "Choose a partner." }, { status: 400 })
      const question = String(body.question ?? "").trim().slice(0, 1000)
      if (question.length < 8) return Response.json({ error: "Write the question in a sentence or two." }, { status: 400 })
      const rows = await querySnowflake("CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(?, 'phone', ?, NULL, NULL, ?)", { binds: [body.partner, question, steward] })
      return Response.json(parse(Object.values(rows[0] ?? {})[0]))
    }
    if (body.action === "revise") {
      const id = Number(body.id)
      if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Unknown request." }, { status: 400 })
      if (!body.measure || !MEASURES.has(body.measure)) return Response.json({ error: "Choose a measure." }, { status: 400 })
      const breakdowns = (Array.isArray(body.breakdowns) ? body.breakdowns : []).filter((b) => BREAKDOWNS.has(b))
      const study = /^[A-Z0-9-]{1,20}$/.test(String(body.study ?? "")) ? String(body.study) : "ALL"
      const owner = await querySnowflake("SELECT PARTNER_ROLE FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE REQUEST_ID = ?", { binds: [id] })
      const partner = String(owner[0]?.PARTNER_ROLE ?? "")
      if (!PARTNERS.has(partner)) return Response.json({ error: "Unknown request." }, { status: 400 })
      const spec = JSON.stringify({ measure: body.measure, breakdowns, study_id: study, purpose: "Revised by the data steward" })
      const rows = await querySnowflake("CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(?, 'phone', '', PARSE_JSON(?), ?, ?)", { binds: [partner, spec, id, steward] })
      const result = parse(Object.values(rows[0] ?? {})[0]) as { error?: string }
      return Response.json(result, { status: result?.error ? 400 : 200 })
    }
    if (body.action === "approve" || body.action === "reject" || body.action === "revoke") {
      const id = Number(body.id)
      if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Unknown request." }, { status: 400 })
      const days = body.action === "approve" ? Math.max(1, Math.min(30, Number(body.days) || 7)) : null
      const rows = await querySnowflake("CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(?, ?, ?, ?, ?)", { binds: [id, body.action, days, String(body.reason ?? "").slice(0, 500), steward] })
      const result = parse(Object.values(rows[0] ?? {})[0]) as { error?: string }
      return Response.json(result, { status: result?.error ? 400 : 200 })
    }
    return Response.json({ error: "Unknown action." }, { status: 400 })
  } catch (e) {
    return Response.json({ error: String(e).slice(0, 300) }, { status: 500 })
  }
}

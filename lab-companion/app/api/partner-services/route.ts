/**
 * GET  /api/partner-services - the partner engine and JupyterLab, and their pool (share-demo/sql/09_partner_services.sql);
 *                              { installed: false } where the partner side isn't in this account
 * POST /api/partner-services - { action: "SUSPEND" | "RESUME", service?: "PARTNER_ENGINE" | "PARTNER_NOTEBOOK" }
 *                              suspends or starts one service, or both when service is omitted (facilitators only)
 */
import { callVariant, isLabAdmin } from "@/lib/lab-mode"

export const dynamic = "force-dynamic"

export async function GET() {
  if (!(await isLabAdmin())) return Response.json({ error: "Facilitators only" }, { status: 403 })
  try {
    return Response.json(await callVariant("CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('STATUS')", []))
  } catch {
    return Response.json({ installed: false, services: [], pool: null })
  }
}

export async function POST(req: Request) {
  if (!(await isLabAdmin())) return Response.json({ error: "Facilitators only" }, { status: 403 })
  const { action, service } = (await req.json().catch(() => ({}))) as { action?: unknown; service?: unknown }
  if (action !== "SUSPEND" && action !== "RESUME") return Response.json({ error: "action must be SUSPEND or RESUME" }, { status: 400 })
  if (service !== undefined && service !== "PARTNER_ENGINE" && service !== "PARTNER_NOTEBOOK") return Response.json({ error: "service must be PARTNER_ENGINE or PARTNER_NOTEBOOK" }, { status: 400 })
  try {
    return Response.json(await callVariant("CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES(?, ?)", [action, service ?? "ALL"]))
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

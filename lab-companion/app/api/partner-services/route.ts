/**
 * GET  /api/partner-services - the partner engine and JupyterLab, and their pool (share-demo/sql/09_partner_services.sql);
 *                              { installed: false } where the partner side isn't in this account
 * POST /api/partner-services - { action: "SUSPEND" | "RESUME" } suspends or starts both (facilitators only)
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
  const { action } = (await req.json().catch(() => ({}))) as { action?: unknown }
  if (action !== "SUSPEND" && action !== "RESUME") return Response.json({ error: "action must be SUSPEND or RESUME" }, { status: 400 })
  try {
    return Response.json(await callVariant("CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES(?)", [action]))
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}

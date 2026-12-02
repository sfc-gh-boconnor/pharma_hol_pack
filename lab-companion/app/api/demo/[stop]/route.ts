/** GET /api/demo/<stop> - the data for one executive demo tour stop (fixed queries on PHARMA_DEMO). */
import { stopData } from "@/lib/demo"

export const dynamic = "force-dynamic"

export async function GET(req: Request, { params }: { params: Promise<{ stop: string }> }) {
  const { stop } = await params
  try {
    const data = await stopData(stop, { refresh: new URL(req.url).searchParams.get("refresh") === "1" })
    if (!data) return Response.json({ error: "Unknown tour stop" }, { status: 404 })
    return Response.json(data)
  } catch (e) {
    console.error(new Date().toISOString(), "[demo] stop failed", stop, e)
    const msg = e instanceof Error ? e.message : "Failed"
    const missing = /does not exist or not authorized/i.test(msg)
    return Response.json(
      { error: missing && stop.startsWith("exec-") ? "The data behind this stop isn't available in this account yet. Costing, clinical and partner-share data are installed with their own modules." : missing ? "The demo data isn't built yet. A facilitator can build it from the Facilitator page (Rebuild the demo)." : msg },
      { status: missing ? 503 : 500 },
    )
  }
}

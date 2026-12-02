/** POST /api/demo/costing-whatif {energy, material, volume, yield} - cost per unit and margin by compound, recalculated in Snowflake. */
import { costingWhatIf, parseWhatIf } from "@/lib/demo-exec"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const input = parseWhatIf(await req.json().catch(() => null))
  if (!input) return Response.json({ error: "Slider values are outside the allowed range." }, { status: 400 })
  try {
    return Response.json({ rows: await costingWhatIf(input) })
  } catch (e) {
    console.error(new Date().toISOString(), "[demo] costing what-if failed", e)
    const msg = e instanceof Error ? e.message : "Failed"
    const missing = /does not exist or not authorized/i.test(msg)
    return Response.json(
      { error: missing ? "The product costing data isn't available in this account yet." : msg },
      { status: missing ? 503 : 500 },
    )
  }
}

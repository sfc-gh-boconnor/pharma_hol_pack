/**
 * GET /api/packs - each business-area pack and whether it is installed in this account (PHARMA_HOL.LAB.PACK_STATUS).
 * An account set up before setup/18_packs.sql has no view: everything then reads as not installed except research.
 */
import { querySnowflake } from "@/lib/snowflake"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const rows = await querySnowflake(
      "SELECT PACK_ID, INSTALLED, APP_URL, BUILT_BY FROM PHARMA_HOL.LAB.PACK_STATUS ORDER BY SORT_ORDER",
    )
    return Response.json({ packs: rows.map((r) => ({ pack: r.PACK_ID, installed: r.INSTALLED === true || r.INSTALLED === "true",
      appUrl: typeof r.APP_URL === "string" && r.APP_URL.startsWith("https://") ? r.APP_URL : null, builtBy: r.BUILT_BY })) })
  } catch {
    return Response.json({ packs: [{ pack: "RESEARCH", installed: true, appUrl: null, builtBy: "Provisioning" }] })
  }
}

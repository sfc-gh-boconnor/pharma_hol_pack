import { PageHeader } from "@/components/page-header"
import { PartnerData } from "@/components/lab/partner-data"

export const dynamic = "force-dynamic"

export default function PartnerDataPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <PageHeader
        eyebrow="Partner data"
        title="See what a partner can read, and query it with Spark"
        description="A real Spark engine reads the research Iceberg tables for each partner, using only the access that partner's role has been granted."
      />
      <PartnerData />
    </main>
  )
}

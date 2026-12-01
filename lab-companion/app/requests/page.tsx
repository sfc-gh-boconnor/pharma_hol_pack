import { PageHeader } from "@/components/page-header"
import { DataRequests } from "@/components/lab/data-requests"

export const dynamic = "force-dynamic"

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <PageHeader
        eyebrow="Data requests"
        title="Answer a partner's question, as detailed as the rules allow"
        description="Partners ask in plain English. The rules choose the finest grouping in which every group holds at least five subjects. You approve, and the answer becomes an Iceberg table only that partner can read, until it expires."
      />
      <DataRequests />
    </main>
  )
}

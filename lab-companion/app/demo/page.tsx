import { PageHeader } from "@/components/page-header"
import { Tour } from "@/components/demo/tour"
import { DemoGate } from "@/components/lab/setup-progress"

export const dynamic = "force-dynamic"

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ tour?: string; stop?: string }> }) {
  const { stop } = await searchParams
  return (
    <main className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <PageHeader
        eyebrow="External sharing demo"
        title="Share governed research data with a partner's own engine"
        description="End to end: share, onboard, request, use the APIs, read from Spark outside Snowflake, and see every read in Snowflake. Each stage lists the security in force."
      />
      <DemoGate><Tour initialTour="research" initialStop={stop} /></DemoGate>
    </main>
  )
}

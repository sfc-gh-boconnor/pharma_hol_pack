import { PageHeader } from "@/components/page-header"
import { Tour } from "@/components/demo/tour"
import { DemoGate } from "@/components/lab/setup-progress"

export const dynamic = "force-dynamic"

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ tour?: string; stop?: string }> }) {
  const { tour, stop } = await searchParams
  return (
    <main className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <PageHeader
        eyebrow="Executive demo"
        title="Share governed research data beyond Snowflake"
        description="A research data-sharing tour: one governed Iceberg estate, familiar partner engines, privacy controls and a practical path to external collaboration."
      />
      <DemoGate><Tour initialTour={tour} initialStop={stop} /></DemoGate>
    </main>
  )
}

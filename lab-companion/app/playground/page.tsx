import { PageHeader } from "@/components/page-header"
import { Playground } from "@/components/lab/playground"

export const dynamic = "force-dynamic"

export default function PlaygroundPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <PageHeader
        eyebrow="Research playground"
        title="Call the Iceberg REST catalogue as a partner"
        description="See the endpoints a partner uses and the responses they get back: the same governed tables, read with the partner's role."
      />
      <Playground />
    </main>
  )
}

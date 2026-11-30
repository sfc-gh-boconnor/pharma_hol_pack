import Link from "next/link"
import { DEMO_ENABLED } from "@/lib/pack"
import { ArrowDown, ArrowRight, Bot, Lightbulb, ShieldCheck, Sparkles, Workflow } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

const GAINS = [
  { icon: Workflow, title: "Share a governed data product", text: "Publish synthetic clinical research data as Iceberg tables that partners can read without a Snowflake seat." },
  { icon: Sparkles, title: "Let AI do the heavy lifting", text: "Cortex Code writes the SQL and checks. You describe the outcome in plain English." },
  { icon: Bot, title: "Work like a partner", text: "Query the same tables from Spark and answer a research question outside Snowflake." },
  { icon: ShieldCheck, title: "Stay in control", text: "Masking and consent filters follow the data, so participant privacy holds when it is shared." },
]

const PRODUCTS = [
  { name: "Clinical research estate", modules: "C0, C1", business: "Research", elsewhere: "clinical operations, safety and regulatory research" },
  { name: "Participant privacy", modules: "GOV1", business: "Research Data Steward", elsewhere: "consent management, de-identification, audit evidence" },
  { name: "Partner access", modules: "GOV2", business: "Platform Engineer", elsewhere: "CRO, academic and biotech collaborations" },
  { name: "Open-engine access", modules: "DE1", business: "Partner Data Scientist", elsewhere: "Spark, Trino and other Iceberg REST clients" },
  { name: "Research questions", modules: "DA1", business: "Partner Data Scientist", elsewhere: "safety signals, biomarker analysis, cohort selection" },
]

const HOW = [
  "Start with C0 to tour the research data, then C1 to explore the Iceberg data product.",
  "Pick the pathway that matches your role. Each module stands alone.",
  "Paste the prompts, then press Check my work to confirm it worked.",
]

/** Home page welcome: the hook, what attendees get out of the lab, and how it works. */
export function Welcome() {
  return (
    <Card className="overflow-hidden">
      <div className="bg-[var(--sf-mid-blue)] px-6 py-8 text-white sm:px-8">
        <p className="font-heading text-xs font-extrabold uppercase tracking-widest text-[var(--sf-star-blue)]">Welcome</p>
        <h2 className="mt-2 max-w-3xl text-2xl sm:text-3xl">What if your research data could be shared safely, without asking partners to use Snowflake?</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/90">
          In the next few hours you&apos;ll publish a governed research data product, protect participant data, give a partner least-privilege access and answer a research question from outside Snowflake, all with AI help.
        </p>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90">
          Everything runs in your own Snowflake account, on realistic synthetic clinical research data, so experiment freely.
        </p>
        {DEMO_ENABLED && <Link href="/demo" className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 font-heading text-xs font-extrabold uppercase tracking-wide text-[var(--sf-mid-blue)] hover:bg-white/90">
          See it finished first: the executive demo <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>}
      </div>
      <CardContent className="space-y-6 pt-6">
        <div>
          <h3 className="text-sm">What you&apos;ll get out of it</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {GAINS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-lg border p-4">
                <Icon className="h-5 w-5 text-primary" aria-hidden />
                <div className="mt-2 text-sm font-semibold">{title}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-sm">Data products you&apos;ll touch</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Participant privacy is the worked example. Every pattern carries over to the others, and to your own.{" "}
            <Link href="/architecture" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">See the architecture <ArrowRight className="h-3 w-3" aria-hidden /></Link>{" "}
            <Link href="/data" className="ml-3 inline-flex items-center gap-1 font-semibold text-primary hover:underline">See the data map <ArrowRight className="h-3 w-3" aria-hidden /></Link>
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {PRODUCTS.map((p) => (
              <div key={p.name} className="flex flex-col rounded-lg border border-t-4 border-t-primary p-4">
                <div className="text-sm font-semibold">{p.name}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{p.business} &middot; {p.modules}</div>
                <p className="mt-2 text-xs leading-relaxed"><span className="font-semibold">Also works for:</span> {p.elsewhere}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-sm">How it works</h3>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm marker:font-semibold marker:text-primary">
              {HOW.map((h) => <li key={h}>{h}</li>)}
            </ol>
          </div>
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Lightbulb className="h-4 w-4 text-primary" aria-hidden /> Take it back to your team
            </div>
            <p className="mt-2 text-sm leading-relaxed">
              As you go, note the one problem in your own work this could solve: a report you rebuild every week, a question ops can&apos;t answer, a check that&apos;s still manual.
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              Bring it to the wrap-up. We&apos;ll help you shape it into a first use case.
            </p>
          </div>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ArrowDown className="h-3.5 w-3.5" aria-hidden /> Choose your pathway below: by role, by use case end to end, or the tour for leaders.
        </p>
      </CardContent>
    </Card>
  )
}

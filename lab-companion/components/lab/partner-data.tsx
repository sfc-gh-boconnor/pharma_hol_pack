"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ApisTable, CatalogCalls, EngineCard, EngineHistory, PartnerSwitch, PyIcebergPanel, SparkQuery, partnerGet, type Who } from "@/components/lab/partner-shared"
import { PartnerCatalogue } from "@/components/lab/partner-catalogue"

// The partner's own JupyterLab (share-demo/sql/08_partner_notebook.sql): partner A's token, Python and R kernels
function NotebookCard() {
  const nb = useQuery<{ url: string | null }>({ queryKey: ["partner", "notebook"], queryFn: () => partnerGet({ op: "notebook" }) })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Work as the partner in JupyterLab</CardTitle>
        <CardDescription>
          The partner&apos;s own notebooks, with only partner A&apos;s token: curl and Python against the Iceberg REST API, PyIceberg, PySpark and R with sparklyr.
          It opens a liver safety review in Python and in R. Sign in with your lab login.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {nb.data?.url ? (
          <Button asChild>
            <a href={nb.data.url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />Open the partner&apos;s JupyterLab</a>
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {nb.isPending ? "Looking for the partner's JupyterLab..." : "The partner's JupyterLab isn't installed in this account yet. It comes with the partner side (setup/provision_account.sh --with-partner-side)."}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export function PartnerData() {
  const [who, setWho] = React.useState<Who>("a")
  return (
    <div className="space-y-6">
      <NotebookCard />
      <PartnerSwitch who={who} onChange={setWho} />
      <EngineCard who={who} />
      <PartnerCatalogue who={who} />
      <CatalogCalls key={`calls-${who}`} who={who} />
      <PyIcebergPanel key={`py-${who}`} who={who} />
      <ApisTable who={who} />
      <SparkQuery key={`spark-${who}`} who={who} />
      <EngineHistory />
    </div>
  )
}

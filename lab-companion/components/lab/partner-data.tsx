"use client"

import * as React from "react"
import { ApisTable, CatalogCalls, EngineCard, EngineHistory, PartnerSwitch, PyIcebergPanel, SparkQuery, type Who } from "@/components/lab/partner-shared"
import { PartnerCatalogue } from "@/components/lab/partner-catalogue"

export function PartnerData() {
  const [who, setWho] = React.useState<Who>("a")
  return (
    <div className="space-y-6">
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

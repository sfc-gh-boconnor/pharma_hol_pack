"use client"

// The request the External sharing demo logged, kept in the browser so later stages and Reset can find it.
import * as React from "react"

export type DemoRequest = { id: number; who: "a" | "b"; status: string; table?: string | null }
const KEY = "external-sharing-demo-request"
const EVENT = "external-sharing-demo-request"

function read(): DemoRequest | null {
  try {
    const v = window.localStorage.getItem(KEY)
    return v ? (JSON.parse(v) as DemoRequest) : null
  } catch {
    return null
  }
}

export function saveDemoRequest(r: DemoRequest | null) {
  if (r) window.localStorage.setItem(KEY, JSON.stringify(r))
  else window.localStorage.removeItem(KEY)
  window.dispatchEvent(new Event(EVENT))
}

export function useDemoRequest(): DemoRequest | null {
  const [r, setR] = React.useState<DemoRequest | null>(null)
  React.useEffect(() => {
    const sync = () => setR(read())
    sync()
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [])
  return r
}

/** The answer table as the partner's engine names it: the namespace and table, without the database. */
export const engineTable = (fqn: string) => fqn.split(".").slice(-2).join(".")

export async function postRequest(body: Record<string, unknown>) {
  const r = await fetch("/api/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const j = await r.json()
  if (!r.ok || j.error) throw new Error(j.error ?? "The request didn't go through")
  return j
}

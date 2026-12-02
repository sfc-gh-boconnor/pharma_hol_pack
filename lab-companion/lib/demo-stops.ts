import { TOURS } from "@/lib/demo-tours"

// Older links name stops that are now part of another stage.
export const STOP_ALIASES: Record<string, string> = { engines: "engine", privacy: "engine", ontology: "next-steps" }

export const isDemoStop = (tour: string, stop: string) =>
  tour === "research" && (TOURS[0].stops as readonly string[]).includes(STOP_ALIASES[stop] ?? stop)

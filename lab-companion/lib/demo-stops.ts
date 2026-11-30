export const DEMO_STOPS = {
  research: ["estate", "engines", "privacy", "how-access", "second-partner", "access", "onboarding", "next-steps"],
} as const

export const isDemoStop = (tour: string, stop: string) =>
  tour === "research" && (DEMO_STOPS.research as readonly string[]).includes(stop)

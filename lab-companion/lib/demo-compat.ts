// Compatibility responses for legacy demo API routes. The research tour does not use them.
export async function askAssistant(..._args: unknown[]): Promise<any> { throw new Error("The research demo has no assistant stop.") }
export async function dataRequest(..._args: unknown[]): Promise<any> { throw new Error("The research demo has no customer data-request stop.") }
export async function inboxList(..._args: unknown[]): Promise<any[]> { return [] }
export async function inboxMessage(..._args: unknown[]): Promise<any> { return null }
export async function caseSearch(..._args: unknown[]): Promise<any[] | null> { return null }
export async function nameLookup(..._args: unknown[]): Promise<any[]> { return [] }
export async function whatIf(..._args: unknown[]): Promise<any> { throw new Error("The research demo has no scenario stop.") }

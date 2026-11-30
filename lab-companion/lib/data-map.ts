/**
 * The data estate shown on the Data map page and toured in C0: data products, the end-to-end
 * architecture and the keys that join products. Row counts on the page come live from the account
 * (/api/data-map); `rows` here is the fallback when the app can't see a schema.
 */

export type DataTable = { name: string; grain: string; rows: number }
export type DataProduct = {
  id: string
  name: string
  business: string
  schema: string
  summary: string
  tables: DataTable[]
  modules: string[]
  alsoWorksFor: string
}

// Template: one entry per data product. Example: reference/banking/lab-companion/lib/data-map.ts
export const DATA_PRODUCTS: DataProduct[] = []

export const JOIN_KEYS: { from: string; to: string; why: string }[] = []

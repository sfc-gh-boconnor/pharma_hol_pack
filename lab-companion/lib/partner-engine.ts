// Server-only: the partner engine's functions, called from the Lab Companion through Snowflake. Partner tokens stay in the engine.
import { querySnowflake } from "@/lib/snowflake"

export type Who = "a" | "b"

type Bind = string | number | boolean | null

async function call(sql: string, binds: Bind[]): Promise<any> {
  const rows = await querySnowflake(sql, { binds })
  const value = Object.values(rows[0] ?? {})[0]
  return typeof value === "string" ? JSON.parse(value) : value
}

export const partnerStatus = () => call("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_STATUS() AS R", [])
export const partnerApis = (who: Who) => call("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_APIS(?) AS R", [who])
export const partnerCatalog = (who: Who, op: string, name: string | null) =>
  call("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG_AS(?, ?, ?) AS R", [who, op, name])
export const partnerQuery = (who: Who, sql: string) => call("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_QUERY_AS(?, ?) AS R", [who, sql])
export const partnerPyIceberg = (who: Who, op: string, table: string | null, columns: string | null, limit: number, filter: string | null) =>
  call("SELECT PHARMA_HOL.SHARE_APPS.ENGINE_PYICEBERG_AS(?, ?, ?, ?, ?, ?) AS R", [who, op, table, columns, limit, filter])

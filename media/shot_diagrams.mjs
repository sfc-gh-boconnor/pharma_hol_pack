// Render the step diagrams at phone, step-column and wide widths, light and dark, and report any sideways overflow.
// Usage (from media/): node shot_diagrams.mjs c0_estate gov1_deid_flow da1_lineage
import { chromium } from "playwright"
import { readFileSync, mkdirSync } from "node:fs"

const names = process.argv.slice(2)
mkdirSync("/tmp/diagram-shots", { recursive: true })
const browser = await chromium.launch({ channel: "chrome" })
for (const name of names) {
  const html = readFileSync(`clips/${name}.html`, "utf8")
  for (const [label, width] of [["phone", 390], ["column", 640], ["wide", 1100]]) {
    for (const scheme of ["light", "dark"]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme })
      await page.setContent(`<!doctype html><html><body style="margin:0;padding:12px">${html}</body></html>`)
      const over = await page.evaluate(() => {
        const bad = [...document.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "auto")
        return { page: document.documentElement.scrollWidth > window.innerWidth + 1, boxes: bad.length }
      })
      await page.screenshot({ path: `/tmp/diagram-shots/${name}-${label}-${scheme}.png`, fullPage: true })
      console.log(`${name} ${label} ${scheme}: sideways scroll ${over.page ? "YES" : "no"}, overflowing boxes ${over.boxes}`)
      await page.close()
    }
  }
}
await browser.close()

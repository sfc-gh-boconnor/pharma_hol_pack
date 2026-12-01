// Manual test checklist for the lab: every module and step from the Lab Companion content,
// with a status and comment per module and per step. Local only, no dependencies.
//   node tools/manual-test/server.mjs        then open http://localhost:4400
// Results autosave to tester-feedback/manual-test-results.json (kept out of the public pack).
import { createServer } from "node:http"
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const CONTENT = join(ROOT, "content", "lab-content.json")
const RESULTS = join(ROOT, "tester-feedback", "manual-test-results.json")
// Cortex Code's replies to each comment (what it changed, what's left); written by CoCo, read-only here
const COCO = join(ROOT, "tester-feedback", "manual-test-coco.json")
const PAGE = join(dirname(fileURLToPath(import.meta.url)), "index.html")
const PORT = Number(process.env.PORT || 4400)

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")) } catch { return fallback }
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" })
  res.end(typeof body === "string" ? body : JSON.stringify(body))
}

createServer(async (req, res) => {
  try {
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      return send(res, 200, await readFile(PAGE, "utf8"), "text/html; charset=utf-8")
    }
    if (req.method === "GET" && req.url === "/api/content") {
      const c = await readJson(CONTENT, { modules: [] })
      // only what the checklist shows
      const modules = c.modules.map((m) => ({
        code: m.code, title: m.title, persona: m.persona, minutes: m.minutes, optional: m.optional,
        steps: m.steps.map((s) => ({
          title: s.title, where: s.where, body: s.body, prompt: s.prompt, sql: s.sql,
          expect: s.expect, checkId: s.checkId, media: s.media,
        })),
      }))
      return send(res, 200, { modules })
    }
    if (req.method === "GET" && req.url === "/api/results") {
      return send(res, 200, await readJson(RESULTS, { tester: "", account: "", modules: {} }))
    }
    if (req.method === "GET" && req.url === "/api/coco") {
      return send(res, 200, await readJson(COCO, { modules: {} }))
    }
    if (req.method === "POST" && req.url === "/api/results") {
      let raw = ""
      for await (const chunk of req) raw += chunk
      const data = JSON.parse(raw)
      data.savedAt = new Date().toISOString()
      await mkdir(dirname(RESULTS), { recursive: true })
      await writeFile(RESULTS, JSON.stringify(data, null, 1))
      return send(res, 200, { ok: true, savedAt: data.savedAt })
    }
    send(res, 404, { error: "not found" })
  } catch (e) {
    send(res, 500, { error: String(e) })
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Manual test checklist: http://localhost:${PORT}  (results: ${RESULTS})`))

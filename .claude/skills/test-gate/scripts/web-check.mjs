#!/usr/bin/env node
// Serve a built web app and check each route at phone widths for sideways
// overflow and console errors. Part of the test-gate skill (release pass).
//
// Usage: node web-check.mjs <dist-dir> (--routes <list> | --routes-file <file>) [--widths 320,390] [--port 4321]
//   --routes       comma-separated paths relative to the dist dir; hash routes allowed:
//                  "index.html,app.html#/app/decks"
//   --routes-file  a file with one path per line (# starts a comment)
//   --widths  viewport widths in px (default 320,390)
// Prints one line per problem, then "web-check: PASS (n checks)" or
// "web-check: FAIL (k of n)". Exit code 0 on pass, 1 on any problem, 2 on bad usage.
// Needs Playwright with Chromium (preinstalled in SSS cloud sessions; no other dependencies).
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const root = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : null
const routesList = opt('routes')
const routesFile = opt('routes-file')
if (!root || !existsSync(root) || (!routesList && !(routesFile && existsSync(routesFile)))) {
  console.error('usage: node web-check.mjs <dist-dir> (--routes <list> | --routes-file <file>) [--widths 320,390] [--port 4321]')
  process.exit(2)
}
// Separate flags, so a route that happens to name a file in the current folder is never read as a list.
const routes = (routesFile ? readFileSync(routesFile, 'utf8').split('\n') : routesList.split(','))
  .map((r) => r.trim())
  .filter((r) => r && !r.startsWith('#'))
const widths = opt('widths', '320,390').split(',').map(Number)
const port = Number(opt('port', 4321))

function loadPlaywright() {
  for (const base of [join(process.cwd(), 'x.js'), import.meta.url]) {
    try { return createRequire(base)('playwright') } catch {}
  }
  console.error('web-check: Playwright not found (install it, or run where it is preinstalled)')
  process.exit(2)
}
const { chromium } = loadPlaywright()

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  let path
  try {
    path = join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'))
  } catch {
    res.writeHead(400); return res.end() // a malformed URL is a bad request, not a crash
  }
  if (!path.startsWith(root)) { res.writeHead(403); return res.end() }
  try {
    const body = await readFile(path)
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404); res.end()
  }
}).listen(port)

const problems = []
let checks = 0
const browser = await chromium.launch()
try {
  for (const width of widths) {
    for (const route of routes) {
      checks++
      const page = await browser.newPage({ viewport: { width, height: 800 } })
      const errors = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`http://localhost:${port}/${route}`, { waitUntil: 'load' })
      await page.waitForTimeout(400)
      const [scrollWidth, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      if (scrollWidth > inner) problems.push(`overflow  ${route} at ${width}px: page is ${scrollWidth}px wide`)
      for (const e of errors) problems.push(`console   ${route} at ${width}px: ${e}`)
      await page.close()
    }
  }
} finally {
  await browser.close()
  server.close()
}

for (const p of problems) console.log(p)
const failed = new Set(problems.map((p) => p.split(':')[0])).size
console.log(problems.length ? `web-check: FAIL (${failed} of ${checks})` : `web-check: PASS (${checks} checks)`)
process.exit(problems.length ? 1 : 0)

// Screenshots of the built Lab at the widths the live app is QA'd at, for docs/compare/.
// Usage: npm run shots   (builds first, then serves dist with vite preview on a free port)
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright') // preinstalled in the cloud image; see CLAUDE.md
const PORT = 4179
const OUT = 'docs/compare/lab'
const WIDTHS = [[390, 844], [1024, 768], [1440, 900]]
const PAGES = [
  { name: 'landing', path: '/', themes: ['dark'] }, // the landing is dark-only by design
  { name: 'dashboard', path: '/app.html#/app', themes: ['dark', 'light'] },
  { name: 'decks', path: '/app.html#/app/decks/ember-rush', themes: ['dark', 'light'] },
  { name: 'coach', path: '/app.html#/app/coach?deck=ember-rush', themes: ['dark', 'light'] },
]

mkdirSync(OUT, { recursive: true })
// Run Vite's own binary (not npx) so killing the server really stops it.
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1500))

const browser = await chromium.launch()
try {
  for (const page of PAGES) {
    for (const theme of page.themes) {
      for (const [w, h] of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
        await ctx.addInitScript((t) => localStorage.setItem('acl-theme', t), theme)
        const p = await ctx.newPage()
        await p.goto(`http://localhost:${PORT}${page.path}`, { waitUntil: 'networkidle' })
        await p.waitForTimeout(900) // let entrances settle
        await p.screenshot({ path: `${OUT}/${page.name}-${w}-${theme}.png`, fullPage: page.name !== 'landing' })
        await ctx.close()
      }
    }
  }
  // Reduced motion: everything must end in the same state, instantly.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  await p.goto(`http://localhost:${PORT}/app.html#/app`, { waitUntil: 'networkidle' })
  await p.screenshot({ path: `${OUT}/dashboard-1440-dark-reduced-motion.png` })
  await ctx.close()
} finally {
  await browser.close()
  server.kill()
}
console.log(`saved to ${OUT}`)

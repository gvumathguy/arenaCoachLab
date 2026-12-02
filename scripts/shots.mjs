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
  { name: 'analysis-overview', path: '/app.html#/app/analysis/overview', themes: ['dark', 'light'] },
  { name: 'analysis-matchups', path: '/app.html#/app/analysis/matchups', themes: ['dark'] },
  { name: 'analysis-hands', path: '/app.html#/app/analysis/hands', themes: ['dark'] },
  { name: 'analysis-cards', path: '/app.html#/app/analysis/cards', themes: ['dark'] },
  { name: 'analysis-games', path: '/app.html#/app/analysis/games', themes: ['dark'] },
  { name: 'analysis-sideboard', path: '/app.html#/app/analysis/sideboard', themes: ['dark'] },
  { name: 'matchview', path: '/app.html#/app/matches/g-mindsilt-1', themes: ['dark', 'light'] },
  { name: 'constructed', path: '/app.html#/app/constructed', themes: ['dark'] },
  { name: 'limited', path: '/app.html#/app/limited/run-1', themes: ['dark'] },
  { name: 'brawl', path: '/app.html#/app/brawl', themes: ['dark'] },
  { name: 'ladders', path: '/app.html#/app/ladders/friday', themes: ['dark'] },
  { name: 'export', path: '/app.html#/app/export', themes: ['dark'] },
  { name: 'settings', path: '/app.html#/app/settings', themes: ['dark', 'light'] },
  { name: 'tutorial', path: '/app.html#/app/tutorial', themes: ['dark'] },
  { name: 'brain', path: '/app.html#/app/brain', themes: ['dark', 'light'] },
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
        // Past the first-run tutorial (it would open over every page).
        await ctx.addInitScript(() => { if (!localStorage.getItem('acl-settings')) localStorage.setItem('acl-settings', JSON.stringify({ showTutorial: false })) })
        const p = await ctx.newPage()
        await p.goto(`http://localhost:${PORT}${page.path}`, { waitUntil: 'networkidle' })
        await p.waitForTimeout(900) // let entrances settle
        await p.screenshot({ path: `${OUT}/${page.name}-${w}-${theme}.jpg`, type: 'jpeg', quality: 85, fullPage: page.name !== 'landing' })
        await ctx.close()
      }
    }
  }
  // Reduced motion: everything must end in the same state, instantly.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  await p.goto(`http://localhost:${PORT}/app.html#/app`, { waitUntil: 'networkidle' })
  await p.screenshot({ path: `${OUT}/dashboard-1440-dark-reduced-motion.jpg`, type: 'jpeg', quality: 85 })
  await ctx.close()
} finally {
  await browser.close()
  server.kill()
}
console.log(`saved to ${OUT}`)

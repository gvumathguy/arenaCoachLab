// Renders index.html to board.png at deviceScaleFactor 2. Run: node mockups/logo/shot.mjs
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const require = createRequire('/opt/node-tools/node_modules/')
const { chromium } = require('playwright')
const here = dirname(fileURLToPath(import.meta.url))
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
await page.goto('file://' + join(here, 'index.html'))
await page.waitForTimeout(1500)
await page.screenshot({ path: join(here, 'board.png'), fullPage: true })
// close-ups of the small sizes, for checking crispness
const sizes = await page.$$('.sizes')
if (process.env.SHOTS_DIR) for (let i = 0; i < sizes.length; i++) await sizes[i].screenshot({ path: join(process.env.SHOTS_DIR, `sizes-${i}.png`) })
await browser.close()

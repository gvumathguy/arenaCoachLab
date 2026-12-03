// Writes the icons from the mark in src/core/site/brandMark.ts: public/favicon.svg, the favicon
// PNGs and favicon.ico (16 and 32 from the simplified 16px drawing, 48 from the full one), the
// manifest icons, apple-touch-icon.png and icon.png. Renders each SVG at its exact pixel size in
// Chromium (Playwright, preinstalled in the cloud image; see CLAUDE.md). Run: npm run icons
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { faviconSvg, markSvg, type MarkDrawing } from '../src/core/site/brandMark.ts'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright') as typeof import('playwright')
const out = (file: string) => new URL(`../public/${file}`, import.meta.url)

type Icon = { file: string; size: number; svg: string; opaque?: boolean }
const icon = (drawing: MarkDrawing, tile: 'rounded' | 'square' = 'rounded', scale = 1.1) => markSvg({ drawing, tile, scale })

const ICONS: Icon[] = [
  { file: 'favicon-16.png', size: 16, svg: icon('small') },
  { file: 'favicon-32.png', size: 32, svg: icon('small') },
  { file: 'icons/Icon-192.png', size: 192, svg: icon('full') },
  { file: 'icons/Icon-512.png', size: 512, svg: icon('full') },
  { file: 'icon.png', size: 512, svg: icon('full') },
  // Maskable: full bleed, the mark inside the 80% safe circle.
  { file: 'icons/Icon-maskable-192.png', size: 192, svg: icon('full', 'square', 0.74) },
  { file: 'icons/Icon-maskable-512.png', size: 512, svg: icon('full', 'square', 0.74) },
  // iOS rounds the corners itself and wants no transparency: a square tile, with room at the corners.
  { file: 'apple-touch-icon.png', size: 180, svg: icon('full', 'square', 0.9), opaque: true },
]
const ICO = [
  { size: 16, svg: icon('small') },
  { size: 32, svg: icon('small') },
  { size: 48, svg: icon('full') },
]

/** A .ico holding PNG images (every current browser reads these). */
function ico(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + 16 * images.length
  const entries = images.map(({ size, png }) => {
    const e = Buffer.alloc(16)
    e.writeUInt8(size % 256, 0)
    e.writeUInt8(size % 256, 1)
    e.writeUInt16LE(1, 4) // colour planes
    e.writeUInt16LE(32, 6) // bits per pixel
    e.writeUInt32LE(png.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += png.length
    return e
  })
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)])
}

writeFileSync(out('favicon.svg'), faviconSvg())

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })
async function render(svg: string, size: number, opaque = false): Promise<Buffer> {
  await page.setViewportSize({ width: size, height: size })
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}img{display:block}</style><img width="${size}" height="${size}" src="${src}">`)
  await page.locator('img').evaluate((img: HTMLImageElement) => img.decode())
  return page.screenshot({ clip: { x: 0, y: 0, width: size, height: size }, omitBackground: !opaque })
}
try {
  for (const { file, size, svg, opaque } of ICONS) {
    writeFileSync(out(file), await render(svg, size, opaque))
    console.log(`public/${file} (${size} px)`)
  }
  const images = []
  for (const { size, svg } of ICO) images.push({ size, png: await render(svg, size) })
  writeFileSync(out('favicon.ico'), ico(images))
  console.log('public/favicon.ico (16, 32, 48 px)')
} finally {
  await browser.close()
}

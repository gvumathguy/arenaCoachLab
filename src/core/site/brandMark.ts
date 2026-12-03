// The Arena Coach mark, direction C3 ("card back, fanned pair", owner's pick 2026-12-03): the old
// mark's steel bars and five colour dashes, without the trend arrow, as the back of a trading card
// with a brass rim, a steel card fanned behind it. Plain shapes, no card art or mana symbols.
// One source for every copy: the app's <Logo>, the landing and site page headers (index.html keeps
// a copy, pinned by a test), public/favicon.svg and the PNG icons (npm run icons).
// Geometry from the mockups (branch ux/logo-mockups, mockups/logo/build.mjs).

export type MarkDrawing = 'full' | 'small'

const TILE = '#14181e'
const CARD = '#161a20'
const BRASS = '#d4b06a'
const STEEL = '#7b98b6'
const STEEL_DEEP = '#536f8b'
// The standard WUBRG shades (src/core/mana.ts), the same five as the old mark's strip.
const WUBRG = ['#F4ECD0', '#4B9FE0', '#8A7B8E', '#B3261E', '#3FA862']

const r = (n: number) => Math.round(n * 100) / 100

/** The card back in a 30 x 42 box. `small` (for 16 px) has two thick bars and a solid colour strip. */
function cardBack(drawing: MarkDrawing): string {
  const small = drawing === 'small'
  const bars: [number, number, number][] = small ? [[4, 12, 9.5], [12.5, 17, 9.5]] : [[5, 10, 5], [12.5, 15, 5], [20, 20, 5]]
  const dashes = small
    ? WUBRG.map((c, k) => `<rect x="${r(4 + k * 4.4)}" y="32.5" width="4.4" height="4.5" fill="${c}"/>`)
    : WUBRG.map((c, k) => `<rect x="${r(4.2 + k * 4.5)}" y="33" width="3.6" height="2.8" rx="1.4" fill="${c}"/>`)
  return [
    `<rect x="0" y="0" width="30" height="42" rx="4" fill="${CARD}" stroke="${BRASS}" stroke-width="${small ? 3 : 2.4}"/>`,
    small ? '' : `<rect x="3" y="3" width="24" height="36" rx="2.2" fill="none" stroke="${BRASS}" stroke-opacity=".35" stroke-width=".8"/>`,
    ...bars.map(([x, h, w]) => `<rect x="${x}" y="${30 - h}" width="${w}" height="${h}" rx="1.2" fill="${STEEL}"/>`),
    ...dashes,
  ].join('')
}

/** The fanned pair in a 64 x 64 box, before the tile's scale. */
function glyph(drawing: MarkDrawing): string {
  return `<g transform="translate(32 54) scale(0.94)">`
    + `<g transform="rotate(14) translate(-15 -42)"><rect x="0" y="0" width="30" height="42" rx="4" fill="${STEEL_DEEP}" stroke="${TILE}" stroke-width="2.6" paint-order="stroke"/></g>`
    + `<g transform="rotate(-6) translate(-15 -42)"><rect x="-1.3" y="-1.3" width="32.6" height="44.6" rx="5" fill="${TILE}"/>${cardBack(drawing)}</g>`
    + `</g>`
}

type Tile = 'rounded' | 'square'
const tileRect = (tile: Tile) => `<rect width="64" height="64"${tile === 'rounded' ? ' rx="14"' : ''} fill="${TILE}"/>`
const scaled = (scale: number, inner: string) => `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${inner}</g>`
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** What goes inside an inline <svg viewBox="0 0 64 64">: the rounded tile and the drawing. */
export function markInner(drawing: MarkDrawing, title?: string): string {
  return `${title ? `<title>${escape(title)}</title>` : ''}${tileRect('rounded')}${scaled(1.1, glyph(drawing))}`
}

/**
 * A standalone SVG of the mark. The defaults are the favicon and top bar look (rounded tile, mark at
 * 1.1); app icons use a square tile (full bleed), the maskable one scale 0.74 (inside the 80% circle).
 */
export function markSvg({ drawing, tile = 'rounded', scale = 1.1 }: { drawing: MarkDrawing; tile?: Tile; scale?: number }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>Arena Coach</title>${tileRect(tile)}${scaled(scale, glyph(drawing))}</svg>\n`
}

/**
 * public/favicon.svg: the full drawing, switching to the 16px drawing when a browser draws it 32 px
 * or smaller (an SVG used as an image answers media queries with its own size, so a tab gets the
 * crisp small drawing and anything larger the full one).
 */
export function faviconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>Arena Coach</title>`
    + `<style>.small{display:none}@media (max-width:32px){.full{display:none}.small{display:inline}}</style>`
    + `${tileRect('rounded')}<g class="full">${scaled(1.1, glyph('full'))}</g><g class="small">${scaled(1.1, glyph('small'))}</g></svg>\n`
}

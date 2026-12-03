// Builds the logo directions: per direction an icon SVG (rounded tile, for favicon and the top bar)
// and a maskable SVG (full bleed, glyph inside the 80% safe circle), then index.html with them inlined.
// Run: node mockups/logo/build.mjs, then node mockups/logo/shot.mjs for board.png
import { writeFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))

const C = {
  tile: '#14181e', ink: '#ebe7e1', steel: '#7b98b6', steelDeep: '#536f8b',
  petrol: '#4f8f9a', petrolText: '#6fb0bb', petrolDeep: '#2f6b75', brass: '#d4b06a', brassDeep: '#a9822f',
}
const r1 = (n) => Math.round(n * 100) / 100
// four-point spark centred on (cx, cy)
function spark(cx, cy, r, w) {
  return `M${cx} ${r1(cy - r)} Q${r1(cx + w)} ${r1(cy - w)} ${r1(cx + r)} ${cy} Q${r1(cx + w)} ${r1(cy + w)} ${cx} ${r1(cy + r)} Q${r1(cx - w)} ${r1(cy + w)} ${r1(cx - r)} ${cy} Q${r1(cx - w)} ${r1(cy - w)} ${cx} ${r1(cy - r)}Z`
}
function star(cx, cy, ro, ri, n = 5) {
  const pts = []
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n
    const r = i % 2 ? ri : ro
    pts.push(`${r1(cx + r * Math.cos(a))},${r1(cy + r * Math.sin(a))}`)
  }
  return pts.join(' ')
}
const gap = (fill) => `fill="${fill}" stroke="${C.tile}" stroke-width="2.6" paint-order="stroke"`

// WUBRG in the app's standard shades (src/core/mana.ts), the same five as today's mark
const WUBRG = ['#F4ECD0', '#4B9FE0', '#8A7B8E', '#B3261E', '#3FA862']

// Card-back takes: today's mark (steel bars and the five WUBRG dashes in a brass-rimmed frame,
// without the trend arrow) becomes the back of a trading card. Each has a full drawing and a 16px
// drawing with fewer, thicker shapes.
function cVariants() {
  // one card back, drawn in a 30 x 42 box at the origin
  const cardBack = (small) => {
    const bars = small
      ? [[4, 12, 9.5], [12.5, 17, 9.5]] // two thick bars
      : [[5, 10, 5], [12.5, 15, 5], [20, 20, 5]]
    const barSvg = bars.map(([x, h, w]) => `<rect x="${x}" y="${30 - h}" width="${w}" height="${h}" rx="1.2" fill="${C.steel}"/>`).join('')
    const dashes = small
      ? WUBRG.map((c, k) => `<rect x="${r1(4 + k * 4.4)}" y="32.5" width="4.4" height="4.5" fill="${c}"/>`).join('')
      : WUBRG.map((c, k) => `<rect x="${r1(4.2 + k * 4.5)}" y="33" width="3.6" height="2.8" rx="1.4" fill="${c}"/>`).join('')
    return `<rect x="0" y="0" width="30" height="42" rx="4" fill="#161a20" stroke="${C.brass}" stroke-width="${small ? 3 : 2.4}"/>${small ? '' : `<rect x="3" y="3" width="24" height="36" rx="2.2" fill="none" stroke="${C.brass}" stroke-opacity=".35" stroke-width=".8"/>`}${barSvg}${dashes}`
  }
  const plain = (fill) => `<rect x="0" y="0" width="30" height="42" rx="4" fill="${fill}" stroke="${C.tile}" stroke-width="2.6" paint-order="stroke"/>`
  const takes = {
    // single card back, upright
    c2: (sm) => `<g transform="translate(17 11)">${cardBack(sm)}</g>`,
    // card back with one card fanned behind it
    c3: (sm) => `<g transform="translate(32 54) scale(0.94)">
      <g transform="rotate(14) translate(-15 -42)">${plain(C.steelDeep)}</g>
      <g transform="rotate(-6) translate(-15 -42)"><rect x="-1.3" y="-1.3" width="32.6" height="44.6" rx="5" fill="${C.tile}"/>${cardBack(sm)}</g>
    </g>`,
    // a short stack (deck) with the card back on top, tilted a few degrees
    c4: (sm) => `<g transform="translate(32 32) rotate(-8) scale(0.92) translate(-17.5 -24)">
      <g transform="translate(5 5.5)">${plain("#3a4756")}</g>
      <g transform="translate(2.5 2.75)">${plain(C.steelDeep)}</g>
      ${cardBack(sm)}
    </g>`,
  }
  const lines = {
    c2: 'Today’s mark, minus the trend arrow, becomes the back of one upright trading card: steel bars over the five colour dashes in a brass rim. Simplest; the bars still hint at stats.',
    c3: 'The same card back with a second card fanned behind it, so it reads as "cards" (a hand) at once while keeping today’s bars and colours.',
    c4: 'The card back on top of a short deck, tilted a few degrees: "your deck", which is what the app tracks.',
  }
  const names = { c2: 'Card back', c3: 'Card back, fanned pair', c4: 'Card back on a deck' }
  return ['c2', 'c3', 'c4'].map((id) => ({ id, name: names[id], line: lines[id] + ' The 16px drawing has two thick bars and a solid colour strip.', glyph: takes[id](false), glyph16: takes[id](true) }))
}

const directions = [
  {
    id: 'a', name: 'Fanned hand',
    line: 'Three cards fanned like an opening hand; the front card carries a spark. The most literal "card game" read, and it holds at 16px as a fan.',
    glyph: `
  <rect x="20" y="15" width="24" height="34" rx="3.5" transform="rotate(-28 32 52)" ${gap(C.steelDeep)}/>
  <rect x="20" y="15" width="24" height="34" rx="3.5" transform="rotate(28 32 52)" ${gap(C.petrol)}/>
  <rect x="20" y="15" width="24" height="34" rx="3.5" ${gap(C.ink)}/>
  <path d="${spark(32, 32, 9, 2.2)}" fill="${C.petrolDeep}"/>`,
  },
  {
    id: 'b', name: 'Card crest',
    line: 'A petrol shield with a brass rim holding one upright card: a guild crest that says "your side of the table". Strong silhouette, calm and trustworthy.',
    glyph: `
  <path d="M32 6.5 L53 13 V30 C53 44 44 53 32 58 C20 53 11 44 11 30 V13 Z" fill="${C.petrolDeep}" stroke="${C.brass}" stroke-width="3.2" stroke-linejoin="round"/>
  <rect x="23" y="16" width="18" height="26" rx="2.8" fill="${C.ink}"/>
  <path d="${spark(32, 29, 6, 1.2)}" fill="${C.petrolDeep}"/>`,
  },
  {
    id: 'c', name: 'Coach’s card',
    line: 'A card on its deck with a compass needle across it: the card game plus the coach pointing the way. Two ideas in one bold shape.',
    glyph: `
  <rect x="21" y="10" width="26" height="38" rx="3.5" transform="rotate(12 34 29)" ${gap(C.steelDeep)}/>
  <rect x="18" y="13" width="26" height="38" rx="3.5" transform="rotate(-6 31 32)" ${gap(C.ink)}/>
  <g transform="rotate(35 31 32)">
    <path d="M31 15 L37.2 32 L24.8 32 Z" fill="${C.petrolDeep}"/>
    <path d="M31 49 L37.2 32 L24.8 32 Z" fill="${C.brassDeep}"/>
    <circle cx="31" cy="32" r="2.1" fill="${C.ink}"/>
  </g>`,
  },
  ...cVariants(),
  {
    id: 'd', name: 'Spark frame',
    line: 'A brass card frame around a five-point petrol star: the frame says "card", the star nods at the five colours without being a mana symbol. Most ownable, a little more abstract.',
    glyph: `
  <rect x="16.5" y="8.5" width="31" height="47" rx="5" fill="#1d242c" stroke="${C.brass}" stroke-width="3.4"/>
  <polygon points="${star(32, 33, 12.5, 5.4)}" fill="${C.petrolText}" stroke="${C.petrolText}" stroke-width="1.2" stroke-linejoin="round"/>`,
  },
]
const RECOMMENDED = 'a'

const icon = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>Arena Coach</title>
  <rect width="64" height="64" rx="14" fill="${C.tile}"/>
  <g transform="translate(32 32) scale(1.1) translate(-32 -32)">${d.glyph}
  </g>
</svg>\n`
// maskable: full-bleed square, glyph scaled so it sits inside the 80% safe circle
const maskable = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>Arena Coach</title>
  <rect width="64" height="64" fill="${C.tile}"/>
  <g transform="translate(32 32) scale(0.74) translate(-32 -32)">${d.glyph}
  </g>
</svg>\n`

for (const d of directions) {
  d.icon = icon(d); d.mask = maskable(d)
  if (d.glyph16) { d.icon16 = icon({ glyph: d.glyph16 }); writeFileSync(join(here, `logo-${d.id}-16.svg`), d.icon16) }
  writeFileSync(join(here, `logo-${d.id}.svg`), d.icon)
  writeFileSync(join(here, `logo-${d.id}-maskable.svg`), d.mask)
}
const uri = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64')

const todayIcon = readFileSync(join(here, '../../public/favicon.svg'), 'utf8')
const todayLine = 'The current mark: a line chart and bars in a rounded square. Reads as a trading or finance app, which is why it is being replaced.'

const sizes = [16, 32, 64, 192]
const sizeCell = (i, i16 = i) => `<div class="cell sizes">${sizes.map((s) => `<figure><img src="${s === 16 ? i16 : i}" width="${s}" height="${s}" alt=""><figcaption>${s}${s === 192 ? ' (shown at 150)' : ''}</figcaption></figure>`).join('')}
      <figure><canvas class="px" data-src="${i16}" width="16" height="16"></canvas><figcaption>16 px, ×4</figcaption></figure>
      <figure><canvas class="px" data-src="${i}" width="32" height="32"></canvas><figcaption>32 px, ×2</figcaption></figure>
    </div>`
const row = (d) => {
  const rec = d.id === RECOMMENDED
  const i = uri(d.icon), m = uri(d.mask), i16 = d.icon16 ? uri(d.icon16) : i
  return `
<section class="dir${rec ? ' dir--rec' : ''}">
  <header><h2>${d.id.toUpperCase()} · ${d.name}${rec ? ' <span class="rec">Recommended</span>' : ''}</h2><p>${d.line}</p></header>
  <div class="cells">
    ${sizeCell(i, i16)}
    <div class="cell bars">
      <div class="bar bar--dark"><img src="${i}" width="26" height="26" alt=""><b>Arena Coach</b><span class="tag">Lab</span><i></i><span class="lnk">Decks</span></div>
      <div class="bar bar--light"><img src="${i}" width="26" height="26" alt=""><b>Arena Coach</b><span class="tag">Lab</span><i></i><span class="lnk">Decks</span></div>
      <div class="tabs tabs--dark"><span class="tab tab--on"><img src="${i16}" width="16" height="16" alt="">Arena Coach<em>×</em></span><span class="tab"><span class="ph"></span>Deck notes<em>×</em></span></div>
      <div class="tabs tabs--light"><span class="tab tab--on"><img src="${i16}" width="16" height="16" alt="">Arena Coach<em>×</em></span><span class="tab"><span class="ph"></span>Deck notes<em>×</em></span></div>
    </div>
    <div class="cell phone">
      <div class="home">
        <div class="app"><span class="ph-icon"></span><small>Notes</small></div>
        <div class="app"><img class="sq" src="${m}" alt=""><small>Arena Coach</small></div>
        <div class="app"><span class="ph-icon round"></span><small>Photos</small></div>
        <div class="app"><img class="ci" src="${m}" alt=""><small>Arena Coach</small></div>
      </div>
      <p class="mask-note">iOS rounded square · Android circle (maskable)</p>
    </div>
  </div>
</section>`
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Arena Coach · logo directions</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Urbanist:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root { --bg:#0d0f12; --surface:#161b21; --line:rgb(255 255 255/.10); --ink:#ebe7e1; --muted:#9aa1aa; --brass:#d4b06a; }
  * { box-sizing:border-box } body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.45 Urbanist,system-ui,sans-serif; padding:32px 40px 40px; width:1440px }
  h1 { font-size:28px; margin:0 0 4px; letter-spacing:-.01em } .lede { color:var(--muted); margin:0 0 24px; max-width:960px }
  .dir { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin-bottom:16px }
  .dir--rec { border-color:color-mix(in srgb,var(--brass) 60%,transparent) }
  .dir header { display:flex; gap:18px; align-items:baseline; margin-bottom:12px } .dir h2 { margin:0; font-size:19px; white-space:nowrap }
  .dir header p { margin:0; color:var(--muted); font-size:14px }
  .rec { font:500 11px/1 'DM Mono',monospace; letter-spacing:.06em; text-transform:uppercase; color:var(--brass); border:1px solid color-mix(in srgb,var(--brass) 50%,transparent); padding:4px 7px; border-radius:99px; vertical-align:3px; margin-left:6px }
  .cells { display:grid; grid-template-columns:500px minmax(0,1fr) 230px; gap:14px; align-items:stretch }
  .cell { min-width:0; border-radius:10px; background:#0f1216; border:1px solid var(--line); padding:14px }
  .sizes { display:flex; align-items:flex-end; gap:14px }
  figure { margin:0; display:flex; flex-direction:column; align-items:center; gap:6px } figcaption { font:11px 'DM Mono',monospace; color:var(--muted); white-space:nowrap }
  .sizes img[width="192"] { width:150px; height:150px }
  canvas.px { width:64px; height:64px; image-rendering:pixelated; outline:1px dashed var(--line) }
  .bars { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px 10px; align-content:center }
  .bar { overflow:hidden; display:flex; align-items:center; gap:8px; height:56px; padding:0 12px; min-width:0; border-radius:8px; font-weight:600; font-size:16px; letter-spacing:-.01em }
  .bar i { flex:1 } .bar .lnk { font-weight:500; font-size:14px; margin-left:8px }
  .bar--dark { background:#0d0f12; color:#ebe7e1; border:1px solid var(--line) } .bar--dark .lnk { color:#9aa1aa }
  .bar--light { background:#ece8e1; color:#1b1815; border:1px solid rgb(26 23 20/.09) } .bar--light .lnk { color:#56514b }
  .tag { font:600 11px/1 Urbanist; letter-spacing:.08em; text-transform:uppercase; padding:4px 7px; border-radius:99px }
  .bar--dark .tag { color:#d4b06a; border:1px solid rgb(212 176 106/.45) } .bar--light .tag { color:#7d5f22; border:1px solid rgb(125 95 34/.45) }
  .tabs { min-width:0; overflow:hidden; display:flex; align-items:flex-end; gap:2px; height:42px; padding:6px 8px 0; border-radius:8px 8px 0 0; font:12px system-ui,sans-serif }
  .tabs--dark { background:#202124; color:#e8eaed } .tabs--light { background:#dee1e6; color:#202124 }
  .tab { display:flex; align-items:center; gap:8px; height:34px; padding:0 12px; flex:1; min-width:0; white-space:nowrap; overflow:hidden; border-radius:8px 8px 0 0 }
  .tab em { margin-left:auto; font-style:normal; opacity:.6 } .tabs--dark .tab--on { background:#35363a } .tabs--light .tab--on { background:#fff }
  .ph { flex:none; width:16px; height:16px; border-radius:4px; background:#8a8f98; opacity:.5 }
  .phone { background:linear-gradient(160deg,#2b3a4a,#1a2430 55%,#3a3226); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px }
  .home { display:grid; grid-template-columns:repeat(2,84px); gap:12px 14px }
  .app { display:flex; flex-direction:column; align-items:center; gap:5px } .app small { font:500 11px system-ui,sans-serif; color:#fff; text-shadow:0 1px 2px rgb(0 0 0/.5) }
  .app .sq, .app .ph-icon { width:60px; height:60px; border-radius:14px } .app .ci, .ph-icon.round { width:60px; height:60px; border-radius:50% }
  .ph-icon { background:rgb(255 255 255/.18) } .mask-note { margin:0; font:11px 'DM Mono',monospace; color:rgb(255 255 255/.7) }
  .foot { color:var(--muted); font-size:13px; margin-top:18px }
</style></head><body>
<h1>Arena Coach · logo directions</h1>
<p class="lede">Four marks, plus three card-back takes under C (today’s bars and five colours as the back of a card), that read as a card-game companion, each at favicon and app-icon sizes (the dashed boxes are the real 16 and 32 pixel renders, enlarged), beside the wordmark on the dark and light top bars, as a browser tab, and on a phone home screen cut from the maskable file. Same palette as the app: petrol, brass and steel blue on near-black. No mana symbols, card art or other brands' marks.</p>
${row(directions.find((d) => d.id === RECOMMENDED))}
${directions.filter((d) => d.id !== RECOMMENDED).map(row).join('')}
<section class="dir"><header><h2>Today</h2><p>${todayLine}</p></header>
  <div class="cells">${sizeCell(uri(todayIcon))}</div></section>
<p class="foot">Sources: mockups/logo/logo-{a,b,c,c2,c3,c4,d}.svg (favicon, top bar), logo-*-maskable.svg (192 and 512 app icons) and logo-{c2,c3,c4}-16.svg (the 16px drawings, used in the tabs and 16 slots). Regenerate with node mockups/logo/build.mjs.</p>
<script>
  for (const c of document.querySelectorAll('canvas.px')) { const im = new Image(); im.onload = () => c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.src = c.dataset.src }
</script>
</body></html>
`
writeFileSync(join(here, 'index.html'), html)
console.log('ok')

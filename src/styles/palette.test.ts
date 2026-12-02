/// <reference types="node" />
// Node types for this test only: app code stays browser-only (tsconfig.app.json).
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Read stylesheets from disk: with `css: false` in vitest.config.ts, importing
// a .css file (even with ?raw) gives an empty string, so a check on it passes
// without reading anything.
const SRC = join(process.cwd(), 'src')
const read = (p: string) => readFileSync(p, 'utf8')
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e: import('node:fs').Dirent) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
const files = Object.fromEntries(walk(SRC).filter((f) => /\.(css|tsx)$/.test(f)).map((f) => [f, read(f)]))
const landing = read(join(process.cwd(), 'index.html'))
const tokens = read(join(SRC, 'styles/tokens.css'))
const dashboard = read(join(SRC, 'features/dashboard/dashboard.css'))

describe('palette', () => {
  it('reads real stylesheets (guards against empty CSS imports)', () => {
    expect(tokens).toContain('--surface')
    expect(Object.keys(files).filter((f) => f.endsWith('.css')).length).toBeGreaterThan(10)
  })

  it('has no espresso or crema left', () => {
    const hits = Object.entries({ ...files, 'index.html': landing }).filter(([, text]) => /espresso|crema/i.test(text)).map(([f]) => f)
    expect(hits).toEqual([])
  })

  // Text colors measured on the surfaces they sit on, in both themes (lesson:
  // contrast-both-themes-both-surfaces). Small text needs 4.5:1.
  const block = (theme: 'dark' | 'light') => {
    const start = theme === 'dark' ? tokens.indexOf(':root') : tokens.indexOf("[data-theme='light']")
    return tokens.slice(start, tokens.indexOf('}', start))
  }
  const hex = (theme: 'dark' | 'light', name: string) => {
    const m = block(theme).match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))
    if (!m) throw new Error(`--${name} has no hex value in ${theme}`)
    return m[1]
  }
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

  it.each(['dark', 'light'] as const)('small text passes 4.5:1 on its surfaces (%s)', (theme) => {
    const pairs: [string, string][] = [
      ['ink-muted', 'surface'], ['ink-muted', 'surface-2'],
      ['win', 'surface'], ['win', 'surface-2'], ['loss', 'surface'], ['loss', 'surface-2'],
      ['brass', 'surface-2'], ['petrol-text', 'surface'], ['on-brass', 'brass'],
      // Text that sits straight on the page (headers, the Sync status and switch, links).
      ['ink-muted', 'bg'], ['petrol-text', 'bg'], ['accent', 'bg'], ['brass', 'bg'], ['win', 'bg'], ['loss', 'bg'],
      // Inputs, export boxes and support messages sit on the raised page colour.
      ['ink', 'bg-raise'], ['ink-muted', 'bg-raise'],
    ]
    for (const [fg, bg] of pairs) expect(ratio(hex(theme, fg), hex(theme, bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
  })

  it('light cards stand off the page, and the mosaic squares and card edges are stronger than in the first light theme', () => {
    expect(ratio(hex('light', 'surface'), hex('light', 'bg'))).toBeGreaterThanOrEqual(1.18)
    const light = block('light')
    expect(Number(light.match(/--card-edge: rgb\([^/]+\/ ([\d.]+)\)/)![1])).toBeGreaterThanOrEqual(0.2)
    const fieldEdge = Number(light.match(/--field-edge: ([\d.]+)/)![1])
    expect(fieldEdge).toBeGreaterThanOrEqual(0.28)
    // Stronger than dark's 0.22, but not so strong the squares pull header text under 4.5:1.
    expect(fieldEdge).toBeLessThanOrEqual(0.34)
    // Inputs and export boxes stay set into the page, not lost in it.
    expect(ratio(hex('light', 'bg'), hex('light', 'bg-raise'))).toBeGreaterThanOrEqual(1.06)
  })

  // Text over the mosaic, deck washes and tinted chips loses contrast against the flat
  // page colour; the measured worst pixel was up to 1.5x darker (PR #54 tester pass), so
  // the light inks used on the page keep that headroom.
  it('light text inks keep headroom over the page for the mosaic and washes behind them', () => {
    for (const [fg, min] of [['ink-muted', 6], ['petrol-text', 5.3], ['loss', 5.3], ['win', 5]] as const) {
      expect(ratio(hex('light', fg), hex('light', 'bg')), `${fg} on bg`).toBeGreaterThanOrEqual(min)
    }
  })

  // The faint ink is for decoration (dots, strokes, the card arrow, placeholders); text
  // people read uses --ink-muted or stronger (lesson: contrast-both-themes-both-surfaces).
  it('no text colour uses the faint ink', () => {
    const allowed = /::placeholder|card-link__arrow|tile__sep/
    const hits: string[] = []
    for (const [f, text] of Object.entries(files)) {
      if (!f.endsWith('.css')) continue
      for (const m of text.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const [sel, body] = [m[1].trim(), m[2]]
        if (/(^|[\s;])(color|fill):\s*var\(--ink-faint\)/.test(body) && !allowed.test(sel)) hits.push(`${f.slice(SRC.length)}: ${sel}`)
      }
    }
    expect(hits).toEqual([])
  })

  it('dashboard text people read never uses the faint ink, and badge text follows the theme', () => {
    for (const cls of ['tile__note', 'kpi__lbl', 'yg__lbl']) {
      const rule = dashboard.match(new RegExp(`\\.${cls} \\{[^}]*\\}`))![0]
      expect(rule, cls).not.toContain('--ink-faint')
    }
    expect(dashboard.match(/\.step__n \{[^}]*\}/)![0]).toContain('var(--on-brass)')
  })

  it('dashboard tile rules are scoped to the dashboard tiles, so other pages keep theirs', () => {
    expect(dashboard).not.toMatch(/^\.tile \{/m)
    expect(dashboard).toMatch(/^\.tiles \.tile \{/m)
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// Read from disk: with css: false, ?raw CSS imports are empty (lesson testing-vitest-css-raw-empty).
const css = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

it('card names get the small card cursor, falling back to the hand', () => {
  const s = css('components/cardName.css')
  expect(s.length).toBeGreaterThan(100)
  expect(s).toMatch(/\.card-name \{[^}]*cursor: url\("data:image\/svg\+xml,[^"]+"\) 3 2, pointer;/)
  expect(s).not.toMatch(/url\("data:[^"]*"[^)]*"/) // no unescaped quote inside the data URI
})

it('the pointer glow stays small and quiet', () => {
  const s = css('styles/glow.css')
  const size = Number(/radial-gradient\((\d+)px circle/.exec(s)?.[1])
  const dark = Number(/--glow-strength, (\d+)%/.exec(s)?.[1])
  const light = Number(/--glow-strength: (\d+)%/.exec(s)?.[1])
  expect(size).toBeLessThanOrEqual(140)
  expect(dark).toBeLessThanOrEqual(16)
  expect(light).toBeLessThanOrEqual(10)
})

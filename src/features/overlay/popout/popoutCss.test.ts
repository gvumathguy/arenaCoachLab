/// <reference types="node" />
// Node types for this test only: app code stays browser-only (tsconfig.app.json).
import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Read from disk: with `css: false`, a CSS import is an empty string.
const css = readFileSync(join(process.cwd(), 'src/features/overlay/popout/popout.css'), 'utf8')

// The pop-up's document (about:blank opened by Document Picture-in-Picture) can be in quirks
// mode, where tables and form controls don't inherit the page's colour and font: dark text on
// the dark theme, a serif in the tracker's table.
it('the pop-up sets colour and font on tables and form controls itself', () => {
  const m = css.match(/:where\(\.pop-root\)\s*:where\(([^)]*)\)\s*\{([^}]*)\}/)
  expect(m).not.toBeNull()
  const [, selectors, decl] = m!
  for (const el of ['table', 'button', 'input', 'select', 'textarea']) expect(selectors).toContain(el)
  expect(decl).toMatch(/font:\s*inherit/)
  expect(decl).toMatch(/color:\s*inherit/)
})

/// <reference types="node" />
// Node types for this test only: app code stays browser-only (tsconfig.app.json).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Read from disk: with `css: false`, a CSS import (even ?raw) is an empty string.
const css = (p: string) => readFileSync(join(process.cwd(), 'src', p), 'utf8')
const shell = css('features/shell/shell.css')
const sheet = css('components/sheet.css')
const tutorial = css('features/tutorial/tutorial.css')
const dashboard = css('features/dashboard/dashboard.css')
/** The declarations of the first rule whose selector is exactly `sel`. */
const rule = (text: string, sel: string) => text.match(new RegExp(`(^|[}\\s])${sel.replace(/[.[\]()*+]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[2] ?? ''

describe('layout rules', () => {
  it('reads real stylesheets', () => {
    for (const text of [shell, sheet, tutorial, dashboard]) expect(text.length).toBeGreaterThan(200)
  })

  // Every stylesheet is global: the phone More sheet once shared `.sheet` with the shared Sheet
  // component, so each Sheet opened in the app drew as an inset card (lesson: web-css-class-names-collide).
  it('the shell styles nothing named .sheet: that name belongs to the Sheet component', () => {
    expect(sheet).toMatch(/\.sheet\s*\{/)
    const rules = shell.replace(/\/\*[\s\S]*?\*\//g, '') // comments may name it
    expect(rules.match(/\.sheet(?![a-z0-9])[\w-]*/gi) ?? []).toEqual([])
  })

  it('the phone More sheet has its own class names in the markup', () => {
    const bar = readFileSync(join(process.cwd(), 'src/features/shell/BottomBar.tsx'), 'utf8')
    expect(bar.match(/className=[{"'`]+sheet[\w-]*/g) ?? []).toEqual([])
    expect(bar).toContain('className="more-sheet"')
    expect(shell).toMatch(/\.more-sheet\s*\{/)
  })

  // The sidebar sticks under the top bar and fills the rest of the window: both read the bar's
  // height from one variable, so the sidebar can't end below the window's edge.
  it('the sidebar is offset by the top bar’s height, from one variable', () => {
    // 44px controls + 12px padding above and below + the 1px rule under the bar.
    expect(rule(shell, '.shell')).toContain('--topbar-h: 69px')
    expect(rule(shell, '.topbar')).toContain('min-height: var(--topbar-h)')
    const side = rule(shell, '.sidebar')
    expect(side).toContain('top: var(--topbar-h)')
    expect(side).toContain('height: calc(var(--vh100) - var(--topbar-h))')
    expect(rule(shell, '.shell__content')).toContain('min-height: calc(var(--vh100) - var(--topbar-h))')
    expect(shell).not.toMatch(/\b61px/)
  })

  it('the tutorial column and its step bar can shrink to a 320px phone', () => {
    expect(rule(tutorial, '.tutorial')).toContain('grid-template-columns: minmax(0, 1fr)')
    const narrow = tutorial.match(/@media \(max-width: 359px\) \{([\s\S]*?\})\s*\}/)?.[1] ?? ''
    expect(narrow).toContain('.tutorial__nav')
    expect(narrow).toContain('minmax(0, 1fr) auto minmax(0, 1fr)')
  })

  it('the dash in a record is text: it uses the muted ink, not the faint one', () => {
    const sep = rule(dashboard, '.tiles .tile__sep')
    expect(sep).toContain('color: var(--ink-muted)')
  })
})

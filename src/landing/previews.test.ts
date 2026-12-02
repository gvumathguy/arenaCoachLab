import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'
import { readFileSync } from 'node:fs'
import { FIXTURE_DECKS } from '../core/fixtures'
import { deckAccent } from '../core/mana'
import { visibleDecks } from '../core/stats'
import { formatCounts } from '../features/decks/deckPicker'
import { PRODUCTS } from '../core/billing/products'
import iconSrc from '../features/shell/Icon.tsx?raw'

// The landing's app previews are static HTML; these tests keep them drawn from
// the app itself: its tokens, its demo decks, its icons and its plan prices.
// Vitest turns CSS imports into empty modules, so read the stylesheets from disk.
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const tokensCss = read('../styles/tokens.css')
const previewsCss = read('./previews.css')
const doc = new DOMParser().parseFromString(html, 'text/html')
/** The Coach mark's path, read from the app's icon set. */
const COACH_PATH = /\n\s*coach: '([^']+)'/.exec(iconSrc)![1]
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()

/** The custom properties declared in the first rule whose selector matches `selector`. */
function vars(css: string, selector: RegExp): Map<string, string> {
  const m = selector.exec(css)
  if (!m) throw new Error(`no rule for ${selector}`)
  const body = css.slice(css.indexOf('{', m.index) + 1, css.indexOf('}', m.index))
  const out = new Map<string, string>()
  for (const d of body.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(d[1], d[2].trim())
  return out
}

describe('landing previews use the app tokens', () => {
  const appDark = vars(tokensCss, /:root,\s*\[data-theme='dark'\]\s*\{/)
  const appLight = vars(tokensCss, /\[data-theme='light'\]\s*\{/)
  const appShared = vars(tokensCss, /\n:root\s*\{/)
  const dark = vars(previewsCss, /\n\.lpv\s*\{/)
  const light = vars(previewsCss, /\n\.lpv--light\s*\{/)

  it('the dark preview tokens equal the app dark theme', () => {
    expect(dark.size).toBeGreaterThan(12)
    for (const [name, value] of dark) expect(value, name).toBe(appDark.get(name) ?? appShared.get(name))
  })

  it('the light preview tokens equal the app light theme', () => {
    expect(light.size).toBeGreaterThan(12)
    for (const [name, value] of light) expect(value, name).toBe(appLight.get(name) ?? appDark.get(name))
  })
})

describe('Decks preview', () => {
  const pickable = visibleDecks(FIXTURE_DECKS).filter((d) => d.format !== 'Brawl')

  for (const where of ['.hero__art', '#decks']) {
    describe(where, () => {
      const root = doc.querySelector(where)!

      it('shows the format chips with the demo counts, All first and pressed', () => {
        const chips = [...root.querySelectorAll('.lpv-fmt')]
        const want = [{ f: 'All', n: pickable.length }, ...formatCounts(pickable).map((c) => ({ f: c.format, n: c.count }))]
        expect(chips.map((c) => text(c))).toEqual(want.map((w) => `${w.f} ${w.n}`))
        expect(chips[0].classList.contains('is-on')).toBe(true)
      })

      it('shows the deck tabs in demo order with each deck’s colors, Ember Rush open', () => {
        const tabs = [...root.querySelectorAll('.lpv-tab')]
        expect(tabs.length).toBeGreaterThanOrEqual(4)
        tabs.forEach((tab, i) => {
          const deck = pickable[i]
          expect(text(tab)).toBe(deck.name)
          expect((tab as HTMLElement).style.getPropertyValue('--deck-g')).toBe(deckAccent(deck.colors).gradient)
        })
        expect(root.querySelector('.lpv-tab.is-on')?.textContent?.trim()).toBe('Ember Rush')
        expect(root.querySelector('.lpv-tab.is-on .lpv-tab__line')).not.toBeNull()
      })

      it('has the All decks button and the deck name with its meta line', () => {
        expect(text(root.querySelector('.lpv-alldecks'))).toBe('All decks')
        expect(text(root.querySelector('.lpv-deck__name'))).toBe('Ember Rush')
        expect(text(root.querySelector('.lpv-deck__meta .lpv-pip--r'))).toBe('R')
        expect(text(root.querySelector('.lpv-deck__meta > span:last-child'))).toBe('Standard · Mono-Red · 60 cards')
      })
    })
  }
})

describe('Sync preview', () => {
  const syncs = [...doc.querySelectorAll('.lpv-sync')]

  it('appears in the hero and the Sync section', () => {
    expect(doc.querySelector('.hero__art .lpv-sync')).not.toBeNull()
    expect(doc.querySelectorAll('#sync .lpv-sync').length).toBeGreaterThanOrEqual(1)
  })

  it('every Sync has the counterclockwise icon or the spinner, a label, three segments and the Auto-sync switch', () => {
    for (const s of syncs) {
      expect(s.querySelector('.lpv-sync__btn path, .lpv-sync__spin')).not.toBeNull()
      expect(s.querySelectorAll('.lpv-sync__seg')).toHaveLength(3)
      expect(text(s.querySelector('.lpv-auto__switch'))).toBe('Auto-sync')
    }
    const icon = doc.querySelector('.lpv-sync__btn svg path')!
    expect(icon.getAttribute('d')).toBe('M16 8a6 6 0 0 0-10.6-3M4 12a6 6 0 0 0 10.6 3')
  })

  it('shows "Sync", "Sync again" and "Synced · 6 new games", with "Last sync … ago" and no countdown', () => {
    const labels = syncs.map((s) => text(s.querySelector('.lpv-sync__label')))
    expect(labels).toContain('Sync')
    expect(labels).toContain('Sync again')
    expect(syncs.map((s) => text(s.querySelector('.lpv-sync__status')))).toContain('Synced · 6 new games')
    expect(syncs.some((s) => /^Last sync \d+ min ago$/.test(text(s.querySelector('.lpv-auto__state'))))).toBe(true)
    expect(doc.body.textContent).not.toMatch(/next sync|countdown/i)
  })
})

describe('Coach preview', () => {
  const coach = doc.querySelector('#coach .lpv-coach')

  it('is the general Coach page: "Ask the Coach" and "Ask about a deck"', () => {
    expect(coach).not.toBeNull()
    expect(text(coach!.querySelector('.lpv-coach__title'))).toBe('Ask the Coach')
    expect(text(coach!.querySelector('.lpv-alldecks'))).toBe('Ask about a deck')
  })

  it('uses the app’s Coach icon as the avatar', () => {
    const av = coach!.querySelectorAll('.lpv-msg__av path')
    expect(av.length).toBeGreaterThan(0)
    for (const p of av) expect(p.getAttribute('d')).toBe(COACH_PATH)
  })

  it('has your bubbles, the Coach’s bubbles and the composer', () => {
    expect(coach!.querySelectorAll('.lpv-msg--me').length).toBeGreaterThan(0)
    expect(coach!.querySelectorAll('.lpv-msg--coach').length).toBeGreaterThan(0)
    expect(text(coach!.querySelector('.lpv-form__ph'))).toBe('Ask the Coach')
  })
})

describe('FAQ prices', () => {
  it('match the Lab plans', () => {
    const faq = [...doc.querySelectorAll('.faq__item')].find((i) => /cost/.test(text(i.querySelector('h3'))))!
    const answer = text(faq.querySelector('p'))
    const live = PRODUCTS.filter((p) => !p.legacy && (p.period === 'month' || p.period === 'year'))
    expect(live.length).toBe(4)
    for (const p of live) expect(answer).toContain(p.price)
    expect(answer).not.toContain('$149')
  })
})

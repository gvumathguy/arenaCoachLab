import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'

// The landing is static HTML (taste-skill), so test its markup directly.
const doc = new DOMParser().parseFromString(html, 'text/html')

describe('landing page', () => {
  it('has one h1 naming the category', () => {
    const h1s = doc.querySelectorAll('h1')
    expect(h1s).toHaveLength(1)
    expect(h1s[0].textContent).toBe('Deck tracker and coach for MTG Arena players')
  })

  it('every "Open the app" button opens the app dashboard', () => {
    const opens = [...doc.querySelectorAll('a')].filter((a) => a.textContent?.trim() === 'Open the app')
    expect(opens.length).toBeGreaterThanOrEqual(3)
    for (const a of opens) expect(a.getAttribute('href')).toBe('app.html#/app')
  })

  it('every in-page link has a target', () => {
    for (const a of doc.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href')!.slice(1)
      expect(doc.getElementById(id), `#${id}`).not.toBeNull()
    }
  })

  it('app deep links use routes the app has', () => {
    const deep = [...doc.querySelectorAll('a[href^="app.html#"]')].map((a) => a.getAttribute('href')!)
    for (const href of deep) expect(href).toMatch(/^app\.html#\/app(\/decks\/[a-z-]+|\/coach\?deck=[a-z-]+|\/brain)?$/)
  })

  it('links to the Brain page', () => {
    expect(doc.querySelector('a[href="app.html#/app/brain"]')).not.toBeNull()
  })

  it('keeps the Fan Content notice', () => {
    expect(doc.body.textContent).toContain('unofficial Fan Content permitted under the Fan Content Policy')
  })

  it('uses the Arena Coach mark, not the kit placeholder', () => {
    expect(doc.querySelectorAll('svg.logo')).toHaveLength(2)
    expect(doc.querySelector('[data-mark="stack"]')).toBeNull()
  })
})

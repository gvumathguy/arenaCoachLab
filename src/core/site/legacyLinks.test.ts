import { describe, expect, it } from 'vitest'
import { legacyAppHash, legacyTarget } from './legacyLinks'

// Links people already have to the live app (arenacoach.io/app, /p/<id>, /l/<id>) must land on
// the matching Lab screen, which lives behind hash routes in app.html.
describe('legacyTarget', () => {
  it('stays put at the app itself, so /app.html -> /app -> link.html can never loop', () => {
    // Clean URLs send /app.html to /app. Should a host ever hand /app to link.html, forwarding would bounce forever.
    expect(legacyTarget('/app', '')).toBeNull()
    expect(legacyTarget('/app', '?page=settings')).toBeNull()
    expect(legacyTarget('/app.html', '')).toBeNull()
  })

  it('opens the dashboard for /app/', () => {
    expect(legacyTarget('/app/', '')).toBe('/app.html#/app')
    expect(legacyTarget('/app/index.html', '')).toBe('/app.html#/app')
  })

  it('keeps a path under /app as the same Lab route', () => {
    expect(legacyTarget('/app/decks/ember-rush', '')).toBe('/app.html#/app/decks/ember-rush')
    expect(legacyTarget('/app/settings/', '?x=1')).toBe('/app.html#/app/settings?x=1')
  })

  it("maps the live app's ?page= sections", () => {
    expect(legacyTarget('/app/', '?page=settings')).toBe('/app.html#/app/settings')
    expect(legacyTarget('/app/', '?page=constructed')).toBe('/app.html#/app/constructed')
    expect(legacyTarget('/app/', '?page=dashboard')).toBe('/app.html#/app')
    expect(legacyTarget('/app/', '?page=nonsense')).toBe('/app.html#/app')
  })

  it('opens a ladder from the link the live ladder page sends people to', () => {
    expect(legacyTarget('/app/', '?page=ladders&ladder=fri-1&by=Ann%20B&ref=ABCDEFGH')).toBe('/app.html#/app/ladders/fri-1?by=Ann+B&ref=ABCDEFGH')
    expect(legacyTarget('/app/', '?page=ladders')).toBe('/app.html#/app/ladders')
  })

  it('opens a shared profile from /p/<id>', () => {
    expect(legacyTarget('/p/AbCdEf123456', '')).toBe('/app.html#/app/u/AbCdEf123456')
    expect(legacyTarget('/p/AbCdEf123456/', '?ref=ABCDEFGH')).toBe('/app.html#/app/u/AbCdEf123456?ref=ABCDEFGH')
  })

  it('opens a ladder invite from /l/<id>, keeping who shared it', () => {
    expect(legacyTarget('/l/friday_night-1', '?by=Ann')).toBe('/app.html#/app/ladders/friday_night-1?by=Ann')
    expect(legacyTarget('/l/abc', '')).toBe('/app.html#/app/ladders/abc')
  })

  it('falls back to the dashboard for anything it does not know or that is not a plain id', () => {
    expect(legacyTarget('/p/', '')).toBe('/app.html#/app')
    expect(legacyTarget('/p/a/b', '')).toBe('/app.html#/app')
    expect(legacyTarget('/l/%3Cscript%3E', '')).toBe('/app.html#/app')
    expect(legacyTarget('/app/../x', '')).toBe('/app.html#/app')
    expect(legacyTarget('/app/a%0Ab', '')).toBe('/app.html#/app')
    expect(legacyTarget('/elsewhere', '')).toBe('/app.html#/app')
  })

  it('never points off the site', () => {
    for (const p of ['//evil.example/app', '/app//evil.example', '/p/https:evil', '/app/\\evil']) {
      expect(legacyTarget(p, '')).toMatch(/^\/app\.html#\/app/)
      expect(legacyTarget(p, '')).not.toContain('evil')
    }
  })

  it('is self-contained, so the redirect page can inline it', () => {
    // vite.config.ts writes legacyTarget.toString() into link.html: no imports or outer names.
    const fn = new Function(`return (${legacyTarget.toString()})`)() as typeof legacyTarget
    expect(fn('/p/AbCdEf123456', '')).toBe('/app.html#/app/u/AbCdEf123456')
    expect(fn('/app', '')).toBeNull()
  })
})

// A host may serve app.html itself for /app?page=… (clean URLs), so the app reads that query too.
describe('legacyAppHash', () => {
  it("turns the live app's ?page= into the Lab route when the app opens without one", () => {
    expect(legacyAppHash('?page=settings', '')).toBe('#/app/settings')
    expect(legacyAppHash('?page=ladders&ladder=fri-1&by=Ann', '')).toBe('#/app/ladders/fri-1?by=Ann')
    expect(legacyAppHash('?page=nonsense', '#')).toBe('#/app')
  })

  it('leaves an address that already has a route, or no old query, alone', () => {
    expect(legacyAppHash('?page=settings', '#/app/decks')).toBeNull()
    expect(legacyAppHash('', '')).toBeNull()
    expect(legacyAppHash('?debug=sync', '')).toBeNull()
  })
})

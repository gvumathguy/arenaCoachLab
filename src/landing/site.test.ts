import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SITE_PAGES, THEME_SNIPPET, expandSitePage, linkPage } from '../../scripts/sitePages'
import { legacyTarget } from '../core/site/legacyLinks'
import { markInner } from '../core/site/brandMark'

// The site around the app (About, Contact, Support, Privacy, Terms, Privacy choices, Guides, 404):
// static pages ported from the live site, with the Lab's header, footer and styles added at build.
const ROOT = resolve(import.meta.dirname, '../..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const page = (file: string) => new DOMParser().parseFromString(expandSitePage(read(file), `/${file}`), 'text/html')
const FAN = 'Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.'

/** The file a relative link on `from` points at (hash and query dropped; a folder means its index). */
function target(from: string, href: string): string {
  const path = href.split('#')[0].split('?')[0]
  const file = join(dirname(from), path)
  return path === '' ? from : path.endsWith('/') || file === '.' ? join(file, 'index.html') : file
}

describe('site pages', () => {
  it('are the fifteen the live site has', () => {
    expect([...SITE_PAGES].sort()).toEqual([
      '404.html', 'about.html', 'contact.html', 'guides/bo1-vs-bo3.html', 'guides/draft-picks.html', 'guides/index.html',
      'guides/limited-deck.html', 'guides/matchups.html', 'guides/mulligans.html', 'guides/screw-and-flood.html',
      'guides/win-rate.html', 'privacy-choices.html', 'privacy.html', 'support.html', 'terms.html',
    ])
    for (const file of SITE_PAGES) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it.each(SITE_PAGES)('%s has one h1, a title and description, and the shared header and footer', (file) => {
    const doc = page(file)
    expect(doc.querySelectorAll('h1')).toHaveLength(1)
    expect(doc.title).toMatch(/ · Arena Coach$/)
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBeTruthy()
    expect(doc.querySelector('header.nav a.btn')?.textContent).toBe('Open the app')
    expect(doc.querySelector('footer')?.textContent).toContain(FAN)
    expect(doc.documentElement.innerHTML).not.toMatch(/<!--site:/)
  })

  it.each(SITE_PAGES.filter((f) => f !== '404.html'))('%s keeps the live canonical address and link preview', (file) => {
    const doc = page(file)
    const clean = file.replace(/index\.html$/, '').replace(/\.html$/, '')
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://arenacoach.io/${clean}`)
    if (file !== 'privacy-choices.html' && file !== 'privacy.html' && file !== 'terms.html' && file !== 'support.html') {
      expect(doc.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(doc.title)
    }
    expect(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe('https://arenacoach.io/og-image.png?v=6')
  })

  it.each(SITE_PAGES)('%s links only to pages and files that exist', (file) => {
    const doc = page(file)
    // The 404 page is served at any address, so its links are from the site's root (<base href="/">).
    const from = file === '404.html' ? '404.html' : file
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!)
    expect(hrefs.length).toBeGreaterThan(8)
    for (const href of hrefs) {
      if (/^(https?:|mailto:)/.test(href)) continue
      expect(href, 'site-absolute links break on a static host under a folder').not.toMatch(/^\//)
      const to = target(from, href)
      expect(existsSync(join(ROOT, to)), `${file}: ${href} -> ${to}`).toBe(true)
      const hash = href.split('#')[1]
      if (hash && !to.endsWith('app.html')) {
        expect(new DOMParser().parseFromString(read(to), 'text/html').getElementById(hash), `${file}: ${href}`).not.toBeNull()
      }
    }
  })

  it.each(SITE_PAGES)('%s loads no ad, analytics or purchase scripts', (file) => {
    // The legal text names AdSense and RevenueCat; what must not come over is anything that loads them.
    const doc = page(file)
    const ADS = /adsbygoogle|googlesyndication|ad-choices|adsense|revenuecat|gtag|google-analytics|googletagmanager|googlefc/i
    expect(doc.querySelectorAll('script[src]')).toHaveLength(0)
    for (const s of doc.querySelectorAll('script')) expect(s.textContent).not.toMatch(ADS)
    expect(doc.querySelector('meta[name="google-adsense-account"]')).toBeNull()
    for (const el of doc.querySelectorAll('link[href], img[src], iframe[src]')) expect(el.getAttribute('href') ?? el.getAttribute('src')).not.toMatch(ADS)
  })

  it('every page is reachable from every footer, and from the landing page', () => {
    const want = ['about.html', 'guides/', 'privacy.html', 'privacy-choices.html', 'terms.html', 'contact.html', 'support.html']
    for (const file of ['about.html', 'privacy.html', '404.html']) {
      const hrefs = [...page(file).querySelectorAll('footer a')].map((a) => a.getAttribute('href'))
      expect(hrefs).toEqual(expect.arrayContaining(want))
    }
    const guide = [...page('guides/mulligans.html').querySelectorAll('footer a')].map((a) => a.getAttribute('href'))
    expect(guide).toEqual(expect.arrayContaining(['../about.html', './', '../privacy.html', '../terms.html']))
    const landing = new DOMParser().parseFromString(read('index.html'), 'text/html')
    const fromLanding = [...landing.querySelectorAll('footer a')].map((a) => a.getAttribute('href'))
    expect(fromLanding).toEqual(expect.arrayContaining(want))
  })

  it('the 404 page works at any address', () => {
    const doc = page('404.html')
    expect(doc.querySelector('base')?.getAttribute('href')).toBe('/')
    expect(doc.querySelector('h1')?.textContent).toBe('Page not found')
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
  })

  it('Privacy choices keeps its text, with the ad controls off and marked as not active here', () => {
    const doc = page('privacy-choices.html')
    expect(doc.body.textContent).toContain('Do Not Sell or Share My Personal Information')
    expect(doc.body.textContent).toContain('If your browser sends a Global Privacy Control signal, we treat it as an opt-out automatically.')
    const buttons = [...doc.querySelectorAll('main button')] as HTMLButtonElement[]
    expect(buttons.map((b) => b.textContent)).toEqual(['Opt out of personalized ads', 'Allow personalized ads', 'Change ad consent'])
    for (const b of buttons) expect(b.disabled).toBe(true)
    expect(doc.getElementById('status')?.textContent).toMatch(/not active on this test site/)
    expect(doc.querySelectorAll('main script')).toHaveLength(0)
  })

  it('the legal pages carry their full text', () => {
    const privacy = page('privacy.html')
    expect(privacy.querySelector('h1')?.textContent).toBe('Arena Coach Privacy Policy')
    expect(privacy.querySelectorAll('main h2')).toHaveLength(15)
    const terms = page('terms.html')
    expect(terms.querySelectorAll('main h2')).toHaveLength(17)
  })
})

describe('icons, manifest and link previews', () => {
  it('the manifest names icons that are in the build', () => {
    const manifest = JSON.parse(read('public/manifest.json')) as { name: string; start_url: string; icons: { src: string }[] }
    expect(manifest.name).toBe('Arena Coach')
    expect(manifest.start_url).toBe('app.html')
    expect(manifest.icons).toHaveLength(4)
    for (const icon of manifest.icons) expect(existsSync(join(ROOT, 'public', icon.src.split('?')[0])), icon.src).toBe(true)
  })

  it.each(['index.html', 'app.html', 'about.html'])('%s links the manifest, icons and apple-touch-icon', (file) => {
    const doc = page(file)
    for (const rel of ['manifest', 'apple-touch-icon', 'icon']) {
      const href = doc.querySelector(`link[rel="${rel}"]`)?.getAttribute('href')
      expect(href, rel).toBeTruthy()
      expect(existsSync(join(ROOT, 'public', href!.replace(/^\.?\//, '').split('?')[0])), `${file}: ${href}`).toBe(true)
    }
  })

  it.each(['index.html', 'app.html', 'about.html', '404.html'])('%s offers the 16 and 32 px favicons and the scalable one', (file) => {
    const doc = page(file)
    const icons = [...doc.querySelectorAll('link[rel="icon"]')].map((l) => [l.getAttribute('href')!.replace(/^\.?\//, ''), l.getAttribute('sizes'), l.getAttribute('type')])
    expect(icons).toEqual([
      ['favicon.ico', '48x48', null],
      ['favicon-16.png', '16x16', 'image/png'],
      ['favicon-32.png', '32x32', 'image/png'],
      ['favicon.svg', 'any', 'image/svg+xml'],
    ])
    for (const [href] of icons) expect(existsSync(join(ROOT, 'public', href!)), href!).toBe(true)
  })

  it('the landing page and the site pages draw the same mark as the app', () => {
    const expected = new DOMParser().parseFromString(`<svg>${markInner('full')}</svg>`, 'text/html').querySelector('svg')!.innerHTML
    const marks = [...new DOMParser().parseFromString(read('index.html'), 'text/html').querySelectorAll('svg.logo'), ...page('about.html').querySelectorAll('svg.logo')]
    expect(marks).toHaveLength(3)
    for (const mark of marks) {
      expect(mark.getAttribute('viewBox')).toBe('0 0 64 64')
      expect(mark.innerHTML).toBe(expected)
    }
  })

  it('the landing page has the live canonical address and preview image', () => {
    const doc = new DOMParser().parseFromString(read('index.html'), 'text/html')
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://arenacoach.io/')
    expect(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe('https://arenacoach.io/og-image.png?v=6')
    expect(existsSync(join(ROOT, 'public/og-image.png'))).toBe(true)
  })
})

describe('old addresses on the lab hosting target', () => {
  const hosting = (JSON.parse(read('firebase.json')) as { hosting: { target: string; cleanUrls: boolean; rewrites: { source: string; destination: string }[]; headers: { source: string; headers: { key: string; value: string }[] }[] }[] }).hosting
  const lab = hosting.find((h) => h.target === 'lab')!

  it('sends /app/**, /p/** and /l/** to the page that forwards them', () => {
    expect(lab.rewrites).toEqual([
      { source: '/app/**', destination: '/link.html' },
      { source: '/p/**', destination: '/link.html' },
      { source: '/l/**', destination: '/link.html' },
    ])
  })

  it('serves pages without .html, as the live site links them (/privacy, /guides/win-rate, /app)', () => {
    expect(lab.cleanUrls).toBe(true)
  })

  it('still asks search engines to stay out of the test site', () => {
    const all = lab.headers.find((h) => h.source === '**')
    expect(all?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' })
  })

  it('the forwarding page runs the tested mapping and nothing else', () => {
    const html = linkPage()
    expect(html).toContain(legacyTarget.toString())
    expect(html).toContain('var to = legacyTarget(location.pathname, location.search)\nif (to) location.replace(to)')
    expect(html).toContain('<meta name="robots" content="noindex">')
    expect(html).not.toMatch(/src=|href="(?!\/app\.html)/)
  })

  it('never lets a browser keep an old page: every page address is no-cache, with or without .html', () => {
    // With clean URLs pages are asked for as /app, /privacy, /guides/win-rate: a rule for *.html alone misses them,
    // and a cached app page would point at script files the next deploy removed.
    const noCache = lab.headers.filter((h) => h.headers.some((x) => x.key === 'Cache-Control' && x.value === 'no-cache')).map((h) => h.source)
    const covers = (path: string) => noCache.some((src) => {
      if (src === path) return true
      if (src.endsWith('/**') && path.startsWith(src.slice(0, -2))) return true
      const group = /^\/@\(([^)]*)\)$/.exec(src)
      return !!group && group[1].split('|').includes(path.slice(1))
    })
    expect(covers('/app')).toBe(true)
    for (const file of SITE_PAGES) {
      if (file === '404.html') continue
      const clean = `/${file.replace(/index\.html$/, '').replace(/\.html$/, '')}`
      expect(covers(clean), clean).toBe(true)
    }
    expect(covers('/guides')).toBe(true)
    expect(noCache).toContain('/**/*.html')
    expect(noCache).toContain('/')
  })
})

describe('the test-site line', () => {
  const LINE = 'Test site: these pages describe the live Arena Coach service at arenacoach.io.'

  it.each(SITE_PAGES)('%s says so once on the lab build, outside the ported text', (file) => {
    const doc = new DOMParser().parseFromString(expandSitePage(read(file), `/${file}`, { testSite: true }), 'text/html')
    const notes = [...doc.querySelectorAll('.sp-test')]
    expect(notes.map((n) => n.textContent)).toEqual([LINE])
    expect(doc.querySelector('main')?.contains(notes[0])).toBe(false)
    expect(read(file)).not.toContain('Test site:')
  })

  it('is not in a production build', () => {
    for (const file of SITE_PAGES) expect(expandSitePage(read(file), `/${file}`, { testSite: false })).not.toContain('Test site:')
  })
})

describe('the app page', () => {
  it('sets a saved Light or System theme before the first paint, as the site pages do', () => {
    const html = expandSitePage(read('app.html'), '/app.html')
    expect(html).toContain(THEME_SNIPPET)
    expect(html.indexOf(THEME_SNIPPET)).toBeLessThan(html.indexOf('<link'))
    expect(html).not.toMatch(/<!--site:/)
    expect(expandSitePage(read('about.html'), '/about.html')).toContain(THEME_SNIPPET)
  })
})

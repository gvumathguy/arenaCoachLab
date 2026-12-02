// The site around the app: About, Contact, Support, Privacy, Terms, Privacy choices, the guides
// and the 404 page. Each is a static HTML file holding only its own <head> lines and its text
// (ported from the live site by scripts/import-site.mts). This Vite plugin adds what they share,
// at build and in dev: the Lab's head (fonts, kit and site styles, icons, theme), header and footer.
// It also writes link.html, the page that forwards the live app's old addresses (firebase.json).
import type { Plugin } from 'vite'
import { legacyTarget } from '../src/core/site/legacyLinks.ts'

export const SITE_PAGES = [
  'about.html', 'contact.html', 'support.html', 'privacy.html', 'terms.html', 'privacy-choices.html', '404.html',
  'guides/index.html', 'guides/win-rate.html', 'guides/mulligans.html', 'guides/screw-and-flood.html',
  'guides/draft-picks.html', 'guides/limited-deck.html', 'guides/bo1-vs-bo3.html', 'guides/matchups.html',
] as const

const FAN = 'Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. &copy;Wizards of the Coast LLC.'

// The Arena Coach mark (src/components/Logo.tsx), as the landing page draws it.
const LOGO = '<svg class="logo" width="26" height="26" viewBox="24 24 464 464" aria-hidden="true"><rect x="40.96" y="40.96" width="430.08" height="430.08" rx="102.14" fill="var(--logo-badge, #161a20)" stroke="#d4b06a" stroke-width="20" /> <g fill="#7b98b6"> <rect x="145.79" y="317.82" width="53.76" height="61.82" rx="10.75" /> <rect x="223.74" y="272.13" width="53.76" height="107.52" rx="10.75" /> <rect x="301.70" y="226.43" width="53.76" height="153.22" rx="10.75" /> </g> <polyline points="124.29,328.58 210.30,256.00 277.50,288.26 376.96,180.74" fill="none" stroke="#E8C27A" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" /> <polygon points="403.84,151.17 328.58,169.98 385.02,226.43" fill="#E8C27A" /> <rect x="98.75" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#F4ECD0" /> <rect x="163.26" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#4B9FE0" /> <rect x="227.78" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#8A7B8E" /> <rect x="292.29" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#B3261E" /> <rect x="356.80" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#3FA862" /></svg>'

// The app's theme (src/hooks/useTheme.ts keeps it in localStorage as acl-theme): dark unless the
// player chose Light, or System on a device set to light. Runs before the first paint.
export const THEME_SNIPPET = `<script>try{var t=localStorage.getItem('acl-theme');if(t==='light'||(t==='system'&&matchMedia('(prefers-color-scheme: light)').matches))document.documentElement.dataset.theme='light'}catch(e){}</script>`

// The header's menu button on phones and tablets (the kit's own script does much more than these pages need).
const MENU = `<script>(function(){var n=document.querySelector('.nav'),b=n&&n.querySelector('.nav__toggle');if(!b)return;function set(o){n.classList.toggle('is-open',o);document.body.classList.toggle('nav-locked',o);b.setAttribute('aria-expanded',String(o))}b.addEventListener('click',function(){set(!n.classList.contains('is-open'))});document.addEventListener('keydown',function(e){if(e.key==='Escape')set(false)})})()</script>`

/** `guides/x.html` sits one folder down; the 404 page is served at any address, so it links from the root. */
const depth = (path: string) => (path.replace(/^\//, '').split('/').length - 1)

function head(path: string): string {
  const is404 = path.endsWith('/404.html')
  return [
    '<meta charset="utf-8">',
    is404 ? '<base href="/">\n<meta name="robots" content="noindex">' : '',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Arena Coach">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="alternate icon" href="/favicon.ico" sizes="16x16 32x32 48x48">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/manifest.json">',
    '<meta name="theme-color" content="#0d0f12">',
    THEME_SNIPPET,
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Urbanist:wght@400..700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">',
    '<link rel="stylesheet" href="/kit/system.css">',
    '<link rel="stylesheet" href="/src/landing/site.css">',
  ].filter(Boolean).join('\n')
}

function header(path: string): string {
  // On the 404 page <base href="/"> would turn an in-page #top into a link to the home page.
  const is404 = path.endsWith('/404.html')
  const up = is404 ? '' : '../'.repeat(depth(path))
  const here = path.replace(/^\//, '')
  const link = (file: string, href: string, label: string) =>
    `<div class="nav__item"><a class="nav__link" href="${up}${href}"${here === file || (file === 'guides/index.html' && here.startsWith('guides/')) ? ' aria-current="page"' : ''}>${label}</a></div>`
  return `<header class="nav nav--centre">
  <div class="wrap nav__bar">
${is404 ? '' : '    <a class="skip-link" href="#top">Skip to content</a>\n'}    <a class="nav__logo" href="${up}./">${LOGO}Arena Coach</a>
    <nav class="nav__links" aria-label="Main">
      ${link('guides/index.html', 'guides/', 'Guides')}
      ${link('about.html', 'about.html', 'About')}
      ${link('support.html', 'support.html', 'Support')}
      ${link('contact.html', 'contact.html', 'Contact')}
    </nav>
    <div class="nav__actions">
      <a class="btn btn--primary" href="${up}app.html#/app">Open the app</a>
    </div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="Menu"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
  </div>
</header>`
}

function footer(path: string): string {
  const up = path.endsWith('/404.html') ? '' : '../'.repeat(depth(path))
  const inGuides = !path.endsWith('/404.html') && depth(path) === 1
  const links: [string, string][] = [
    ['about.html', 'About'], [inGuides ? './' : 'guides/', 'Guides'], ['privacy.html', 'Privacy'], ['privacy-choices.html', 'Privacy choices'],
    ['terms.html', 'Terms'], ['contact.html', 'Contact'], ['support.html', 'Support'],
  ]
  return `<footer class="sp-footer">
  <div class="wrap">
    <nav class="sp-footer__links" aria-label="Site">
      ${links.map(([href, label]) => `<a href="${href === './' ? href : up + href}">${label}</a>`).join('')}
    </nav>
    <p class="sp-footer__fan">${FAN}</p>
    <p>&copy; 2026 Schroeder&#x27;s Software Solutions, LLC &middot; <a href="mailto:schroederssoftwaresolutions@gmail.com">schroederssoftwaresolutions@gmail.com</a></p>
  </div>
</footer>
${MENU}`
}

/** On the test site only: the ported pages describe the live service (ads, purchases, accounts), which this build has none of. */
const TEST_SITE = '<p class="sp-test" role="note">Test site: these pages describe the live Arena Coach service at arenacoach.io.</p>'

export interface SiteOptions {
  /** The lab (test) build: a line above each site page says what the pages describe. Off for production. */
  testSite: boolean
}

/**
 * A page with its shared parts filled in. `path` is the page's address from the site root (`/guides/x.html`).
 * Site pages get the head, header and footer; app.html gets only the theme snippet (`<!--site:theme-->`).
 */
export function expandSitePage(html: string, path: string, opts: SiteOptions = { testSite: true }): string {
  return html
    .replace('<!--site:theme-->', () => THEME_SNIPPET)
    .replace('<!--site:head-->', () => head(path))
    .replace('<!--site:header-->', () => header(path) + (opts.testSite ? `\n${TEST_SITE}` : ''))
    .replace('<!--site:footer-->', () => footer(path))
}

/**
 * link.html: hosting rewrites the live app's old addresses (/app/**, /p/<id>, /l/<id>) to this
 * page, which sends the browser on to the same screen in the Lab. Everything is inline and
 * site-absolute, because the page is served at those other addresses.
 */
export function linkPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Arena Coach</title>
<script>
${legacyTarget.toString()}
var to = legacyTarget(location.pathname, location.search)
if (to) location.replace(to)
</script>
</head>
<body>
<p><a href="/app.html">Open Arena Coach</a></p>
</body>
</html>
`
}

export function sitePages(opts: SiteOptions = { testSite: true }): Plugin {
  return {
    name: 'site-pages',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, ctx) => expandSitePage(html, ctx.path, opts),
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'link.html', source: linkPage() })
    },
  }
}

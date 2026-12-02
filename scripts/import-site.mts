// Ports the live site's pages (mtgArenaCoach app/web: about, contact, support, privacy, terms,
// privacy-choices, 404 and guides/) into the Lab's static pages. Run after the live text changes:
//   npm run site -- /path/to/mtgArenaCoach
// The text is copied as it is (legal text must never be reworded here). Only these change:
//   - the live head and chrome go; the Lab's are added at build (scripts/sitePages.ts)
//   - site-absolute links become relative files (/about -> about.html, /app/ -> app.html#/app)
//   - class names take the Lab's (sp-*; buttons use the kit's .btn)
//   - no ad, analytics or purchase scripts or tags come over; on Privacy choices the ad controls
//     are switched off and say so, since they depend on those scripts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITE_PAGES } from './sitePages.ts'

const live = process.argv[2]
if (!live) {
  console.error('usage: npm run site -- /path/to/mtgArenaCoach')
  process.exit(2)
}
const WEB = join(live, 'app/web')
const OUT = fileURLToPath(new URL('..', import.meta.url))

const INERT = 'These controls are not active on this test site: it shows no ads and loads no ad scripts, so there is nothing to opt out of here.'

function one(html: string, re: RegExp, what: string, file: string): string {
  const m = re.exec(html)
  if (!m) throw new Error(`${file}: no ${what}`)
  return m[1]
}

/** `/about#plans` -> `about.html#plans`, from a page `depth` folders down. */
function relink(href: string, depth: number): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  const up = '../'.repeat(depth)
  const [path, hash = ''] = href.split('#')
  const tail = hash ? `#${hash}` : ''
  if (path === '/') return `${up}./${tail}`
  if (path === '/app/' || path === '/app') return `${up}app.html#/app`
  if (path === '/guides/') return (depth ? './' : 'guides/') + tail
  const file = `${path.slice(1)}.html`
  if (!(SITE_PAGES as readonly string[]).includes(file)) throw new Error(`link to a page that is not ported: ${href}`)
  return `${depth ? file.replace(/^guides\//, '') : file}${tail}`
}

const CLASSES: Record<string, string> = { btn: 'btn btn--primary', alt: '', muted: 'muted' }
function reclass(list: string): string {
  const names = list.split(/\s+/).filter(Boolean)
  if (names.includes('btn')) return names.includes('alt') ? 'btn btn--secondary' : 'btn btn--primary'
  return names.map((n) => CLASSES[n] ?? `sp-${n}`).filter(Boolean).join(' ')
}

for (const file of SITE_PAGES) {
  const src = readFileSync(join(WEB, file), 'utf8')
  const depth = file.split('/').length - 1
  const headHtml = one(src, /<head>([\s\S]*?)<\/head>/, '<head>', file)
  // Title, description, canonical and the link-preview tags, as live has them. Nothing else from the head.
  const keep = headHtml.match(/<title>[\s\S]*?<\/title>|<meta name="description"[^>]*>|<link rel="canonical"[^>]*>|<meta property="og:(?:title|description|image)"[^>]*>/g) ?? []
  // The older live pages (privacy, terms, support) have no canonical tag; theirs is their live address.
  if (file !== '404.html' && !keep.some((l) => l.startsWith('<link rel="canonical"'))) keep.push(`<link rel="canonical" href="https://arenacoach.io/${file.replace(/\.html$/, '')}">`)
  if (file !== '404.html' && !keep.some((l) => l.startsWith('<meta property="og:image"'))) keep.push('<meta property="og:image" content="https://arenacoach.io/og-image.png?v=6">')

  let body = one(src, /<main><div class="wrap">\n?([\s\S]*?)\n?<\/div><\/main>/, '<main>', file)
  body = body.replace(/href="([^"]*)"/g, (_, href: string) => `href="${relink(href, depth)}"`)
  body = body.replace(/class="([^"]*)"/g, (_, list: string) => `class="${reclass(list)}"`)
  if (file === 'privacy-choices.html') {
    body = body.replace(/<button /g, '<button disabled ').replace('<p id="status" class="muted" role="status"></p>', `<p id="status" class="muted sp-inert" role="status">${INERT}</p>`)
    if (!body.includes(INERT)) throw new Error('privacy-choices.html: the status line moved; update import-site.mts')
  }
  if (/<script|adsbygoogle|googlesyndication/i.test(body)) throw new Error(`${file}: a script in the page text`)

  const page = `<!doctype html>
<html lang="en" data-type="software" data-radius="soft" data-buttons="tonal">
<head>
<!--site:head-->
<!-- Ported from the live site (app/web/${file}) by scripts/import-site.mts: the text is live's, unchanged.
     To change it, edit it there and run \`npm run site\`. The shared head, header and footer come from scripts/sitePages.ts. -->
${keep.join('\n')}
</head>
<body>
<!--site:header-->
<main id="top" class="sp-main"><div class="wrap sp-doc">
${body}
</div></main>
<!--site:footer-->
</body>
</html>
`
  mkdirSync(dirname(join(OUT, file)), { recursive: true })
  writeFileSync(join(OUT, file), page)
  console.log(`wrote ${file}`)
}

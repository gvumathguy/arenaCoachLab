/**
 * Where an address from the live app lands in the Lab. The live app answered at /app (with
 * `?page=<section>`), /p/<id> (a shared profile) and /l/<id> (a ladder invite); the Lab's
 * screens are hash routes in app.html. Returns a same-site address, always under /app.html,
 * or null when the address is the app itself (/app, /app.html): forwarding those would loop,
 * since a host with clean URLs sends /app.html back to /app.
 *
 * Self-contained on purpose (no imports, no outer names): vite.config.ts inlines this
 * function's source into link.html, the page hosting rewrites those old paths to.
 */
export function legacyTarget(pathname: string, search: string): string | null {
  if (pathname === '/app' || pathname === '/app.html') return null
  const home = '/app.html#/app'
  const id = /^[A-Za-z0-9_-]{1,64}$/
  // One plain path segment: no escapes, slashes, colons or dot-only names.
  const segment = /^(?!\.+$)[A-Za-z0-9_.~-]+$/
  const sections = ['constructed', 'limited', 'brawl', 'ladders', 'decks', 'coach', 'overlay', 'export', 'settings', 'admin']

  const parts = pathname.split('/')
  if (parts.shift() !== '') return home
  if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop()
  if (!parts.length || !parts.every((p) => segment.test(p))) return home

  const params = new URLSearchParams(search)
  const query = (drop: string[]) => {
    const kept = new URLSearchParams()
    params.forEach((v, k) => { if (!drop.includes(k)) kept.append(k, v) })
    const s = kept.toString()
    return s ? `?${s}` : ''
  }

  const [root, second] = parts
  if (root === 'p' && parts.length === 2 && id.test(second)) return `${home}/u/${second}${query([])}`
  if (root === 'l' && parts.length === 2 && id.test(second)) return `${home}/ladders/${second}${query([])}`
  if (root !== 'app') return home
  if (parts.length === 1 || (parts.length === 2 && second === 'index.html')) {
    // The live app kept its section in ?page=, and a ladder link in ?page=ladders&ladder=<id>.
    const page = params.get('page') ?? ''
    const ladder = params.get('ladder') ?? ''
    if (page === 'ladders' && id.test(ladder)) return `${home}/ladders/${ladder}${query(['page', 'ladder'])}`
    return `${home}${sections.includes(page) ? `/${page}` : ''}${query(['page', 'ladder'])}`
  }
  return `/app.html#/${parts.join('/')}${query([])}`
}

/**
 * The same, from inside the app: a host with clean URLs may serve app.html itself for the live
 * app's `/app?page=settings`, without passing through link.html. Returns the hash route to open,
 * or null when the address already has one or carries no old query.
 */
export function legacyAppHash(search: string, hash: string): string | null {
  if (hash.length > 1) return null
  const params = new URLSearchParams(search)
  if (!params.has('page') && !params.has('ladder')) return null
  return (legacyTarget('/app/', search) ?? '').slice('/app.html'.length) || null
}

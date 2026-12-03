/**
 * Which build this is, decided once at build time from the build's environment
 * (vite.config.ts bakes it into the app as constants; nothing reads it at runtime).
 *
 * - `SITE_TARGET=production`: the build that replaces the live app at arenacoach.io. No "Lab"
 *   tag, no Brain page, no tester switch, no "Test site" line on the site pages.
 * - `LAB_BACKEND=on`: the real backend (`CONFIG.backend`). In a production build it is the live
 *   project; in any other build, the local emulators.
 *
 * `npm run build:prod` sets both. Every other build is the Lab's (the test site), backend off.
 */
export interface BuildTarget {
  production: boolean
  backend: boolean
}

export function buildTarget(env: Record<string, string | undefined>): BuildTarget {
  return { production: env.SITE_TARGET === 'production', backend: env.LAB_BACKEND === 'on' }
}

/** The constants vite.config.ts defines from a target (read by src/core/build.ts). */
export function buildDefines(t: BuildTarget): Record<string, string> {
  return { __LAB_PRODUCTION__: JSON.stringify(t.production), __LAB_BACKEND__: JSON.stringify(t.backend) }
}

const LAB_BLOCK = /<!--lab:start-->[\s\S]*?<!--lab:end-->/g
const MARKERS = /<!--lab:(start|end)-->/g

/**
 * The static HTML pages (landing, app.html) for a build: the production build drops every
 * `<!--lab:start-->…<!--lab:end-->` block and the "Lab" in "Arena Coach Lab"; the Lab's build
 * keeps the blocks and only drops the markers.
 */
export function pageHtml(html: string, production: boolean): string {
  if (!production) return html.replace(MARKERS, '')
  return html.replace(LAB_BLOCK, '').replace(/Arena Coach Lab/g, 'Arena Coach')
}

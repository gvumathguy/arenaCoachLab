import { sanitize } from '../../core/coachQuota'

/** "Nov 29, 21:14" in the viewer's time (live `_when`: MMM d, HH:mm). */
export function issueWhen(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

/** Free text from a ticket as shown: the shared cleaner, capped. */
export const shown = (text: string, max: number) => sanitize(text, max)

/** "Chrome on Windows": the browser and system, no version numbers (live's diagnostics `device`). */
export function deviceLabel(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown'
  return `${browser} on ${os}`
}

/** At most `max` code points, with "…" when cut (never splitting an emoji). */
export function cut(text: string, max: number): string {
  const points = Array.from(text)
  return points.length <= max ? text : `${points.slice(0, max).join('').trimEnd()}…`
}

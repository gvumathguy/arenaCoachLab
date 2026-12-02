/**
 * A Discord username as typed, cleaned (the live app's cleanDiscordName): trimmed, a leading @
 * dropped, and accepted only when it is a username (letters, digits, _ and ., 2–32 long, with an
 * optional old-style #1234 tag). Anything else is null, so nothing but a plain name is ever saved or shown.
 */
export function cleanDiscordName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let s = raw.trim()
  if (s.startsWith('@')) s = s.slice(1).trim()
  return /^[A-Za-z0-9_.]{2,32}(#\d{4})?$/.test(s) ? s : null
}

/**
 * What a Sync read, as the live app records it on the account
 * (users/{uid}.logFingerprints: log key → fingerprint; sync_service.dart
 * `rawLogKey` and `logFingerprint`). The keys are live's own, so one log is
 * one entry whichever app read it. The Lab's prints start `lab1:` instead of
 * live's `p<parser version>:`, so the old app never takes a log the Lab read
 * as one it already parsed itself (the Lab stores less detail per game; the old
 * app should still read the log and fill it in).
 */

/** Marks the Lab's prints (bump the number when the Lab's parser changes what it saves). */
export const LAB_PRINT_PREFIX = 'lab1'

/** Live's log key: the file name (unsafe characters as `_`) and an FNV-1a of its first 4096 characters. */
export function rawLogKey(name: string, text: string): string {
  const head = text.length > 4096 ? text.slice(0, 4096) : text
  let h = 0x811c9dc5
  for (let i = 0; i < head.length; i++) h = Math.imul(h ^ head.charCodeAt(i), 0x01000193) >>> 0
  return `${name.replace(/[^A-Za-z0-9._-]/g, '_')}_${h.toString(16)}`
}

/** The log's length and a SHA-256 of its last 1 MB (live's shape). Null when the browser can't hash. */
export async function logFingerprint(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) return null
  const tail = text.length > 1 << 20 ? text.slice(text.length - (1 << 20)) : text
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(tail))
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  return `${LAB_PRINT_PREFIX}:${text.length}:${hex}`
}

/** Every log read, keyed as live keys them (logs that can't be hashed are left out). */
export async function logFingerprints(files: readonly { name: string; text: string }[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const f of files) {
    const p = await logFingerprint(f.text)
    if (p) out[rawLogKey(f.name, f.text)] = p
  }
  return out
}

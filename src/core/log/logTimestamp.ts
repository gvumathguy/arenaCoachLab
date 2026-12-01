/**
 * Best-effort timestamps for Player.log lines (port of log_timestamp.dart).
 * Arena writes the machine's local date format: `1/23/2025 6:41:30 PM`,
 * `23/01/2025 18:41:30`, `23.01.2025 18:41:30`, `2025-01-23 18:41:30`.
 * Line timestamps are local time; epoch values in JSON are UTC.
 */
const LINE_RE =
  /^(?:\[[^\]]{1,40}\])?\s*(\d{1,4})([/.-])(\d{1,2})[/.-](\d{1,4})[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?\s*([AaPp]\.?[Mm]\.?)?/

export function timestampFromLine(line: string): Date | null {
  if (!line) return null
  const c0 = line.charCodeAt(0)
  if (!(c0 >= 0x30 && c0 <= 0x39) && c0 !== 0x5b) return null
  const m = LINE_RE.exec(line)
  if (!m) return null
  const a = Number(m[1])
  const sep = m[2]
  const b = Number(m[3])
  const c = Number(m[4])
  let hour = Number(m[5])
  const minute = Number(m[6])
  const second = m[7] ? Number(m[7]) : 0
  const ampm = m[8]?.toLowerCase().replace(/\./g, '')
  let year: number, month: number, day: number
  if (m[1].length === 4) {
    year = a
    month = b
    day = c
  } else {
    year = c < 100 ? 2000 + c : c
    if (sep === '.' || sep === '-' || a > 12) {
      day = a
      month = b
    } else {
      month = a
      day = b
    }
  }
  if (ampm === 'pm' && hour < 12) hour += 12
  if (ampm === 'am' && hour === 12) hour = 0
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  if (hour > 23 || minute > 59 || second > 59) return null
  if (year < 2000 || year > 2200) return null
  return new Date(year, month - 1, day, hour, minute, second)
}

/** Unix ms, unix seconds, or .NET ticks (number or numeric string). UTC. */
export function timestampFromEpoch(v: unknown): Date | null {
  let n: number | null = null
  if (typeof v === 'number') n = v
  else if (typeof v === 'string') {
    const t = v.trim()
    if (/^-?\d+(\.\d+)?$/.test(t)) n = Number(t)
    else {
      const d = new Date(t)
      return Number.isNaN(d.getTime()) ? null : d
    }
  }
  if (n == null || n <= 0) return null
  let ms: number
  if (n > 1e17) ms = Math.round((n - 621355968000000000) / 10000)
  else if (n > 1e11) ms = Math.round(n)
  else if (n > 1e9) ms = Math.round(n * 1000)
  else return null
  const d = new Date(ms)
  const y = d.getUTCFullYear()
  return y < 2015 || y > 2200 ? null : d
}

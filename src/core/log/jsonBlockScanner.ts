/**
 * Incremental, brace-balanced JSON object extractor (port of the live app's
 * json_block_scanner.dart). Feed it log lines; it returns the complete
 * top-level `{...}` texts it finds, on one line or across many. Braces inside
 * JSON strings (including escaped quotes) are ignored.
 */
export class JsonBlockScanner {
  private buf: string[] = []
  private bufLen = 0
  private depth = 0
  private inString = false
  private escape = false
  private lines = 0
  private readonly maxChars: number
  private readonly maxLines: number

  constructor(opts: { maxChars?: number; maxLines?: number } = {}) {
    this.maxChars = opts.maxChars ?? 64 * 1024 * 1024
    this.maxLines = opts.maxLines ?? 500_000
  }

  /** True while a block has been opened but not yet closed. */
  get inBlock(): boolean {
    return this.depth > 0
  }

  /** Drops any partially accumulated block. */
  reset(): void {
    this.buf = []
    this.bufLen = 0
    this.depth = 0
    this.inString = false
    this.escape = false
    this.lines = 0
  }

  /** Scans `line` from `start`; returns every block that completed on it. */
  feed(line: string, start = 0): string[] {
    const out: string[] = []
    let i = start
    const n = line.length
    let segStart = -1
    if (this.depth === 0) {
      i = line.indexOf('{', i)
      if (i < 0) return out
    } else {
      segStart = i
    }
    while (i < n) {
      if (this.depth === 0) {
        i = line.indexOf('{', i)
        if (i < 0) break
        segStart = i
        this.inString = false
        this.escape = false
      }
      const c = line.charCodeAt(i)
      if (this.inString) {
        if (this.escape) this.escape = false
        else if (c === 0x5c) this.escape = true
        else if (c === 0x22) this.inString = false
      } else if (c === 0x22) {
        this.inString = true
      } else if (c === 0x7b) {
        this.depth++
      } else if (c === 0x7d) {
        this.depth--
        if (this.depth === 0) {
          this.buf.push(line.substring(segStart, i + 1))
          out.push(this.buf.join(''))
          this.buf = []
          this.bufLen = 0
          this.lines = 0
          segStart = -1
        }
      }
      i++
    }
    if (this.depth > 0 && segStart >= 0) {
      const seg = line.substring(segStart)
      this.buf.push(seg, '\n')
      this.bufLen += seg.length + 1
      this.lines++
      if (this.lines > this.maxLines || this.bufLen > this.maxChars) this.reset()
    }
    return out
  }
}

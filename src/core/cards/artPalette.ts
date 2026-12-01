/**
 * The colors of a card's art as a coarse grid (an allusion to the art, never the
 * art itself): Scryfall's art crop is read at runtime, averaged into `cols` × `rows`
 * tiles, and only those colors are kept (in this browser). The image is not stored
 * or shown. Card images stay in hover previews only.
 */

export const ART_COLS = 12
export const ART_ROWS = 8
const KEY = (id: number) => `acl-art-v1-${id}`

const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')

/** Averages RGBA pixels (`w` × `h`) into `cols` × `rows` tile colors, row by row. Pure. */
export function averageBlocks(data: ArrayLike<number>, w: number, h: number, cols = ART_COLS, rows = ART_ROWS): string[] {
  const out: string[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c * w) / cols), x1 = Math.max(x0 + 1, Math.floor(((c + 1) * w) / cols))
      const y0 = Math.floor((r * h) / rows), y1 = Math.max(y0 + 1, Math.floor(((r + 1) * h) / rows))
      let R = 0, G = 0, B = 0, n = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4
          R += data[i]; G += data[i + 1]; B += data[i + 2]; n++
        }
      }
      out.push(`#${hex(R / n)}${hex(G / n)}${hex(B / n)}`)
    }
  }
  return out
}

function cached(id: number): string[] | null {
  try {
    const raw = localStorage.getItem(KEY(id))
    const v = raw ? (JSON.parse(raw) as string[]) : null
    return v && v.length === ART_COLS * ART_ROWS ? v : null
  } catch {
    return null
  }
}

const pending = new Map<number, Promise<string[] | null>>()

/** The art's tile colors for an Arena card id (null when Scryfall lacks it or the browser can't read it). */
export function artTiles(grpId: number): Promise<string[] | null> {
  const hit = cached(grpId)
  if (hit) return Promise.resolve(hit)
  const inflight = pending.get(grpId)
  if (inflight) return inflight
  const p = new Promise<string[] | null>((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') return resolve(null)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      try {
        // Read at a small size (cheap), then average into tiles.
        const w = ART_COLS * 6, h = ART_ROWS * 6
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, w, h)
        const tiles = averageBlocks(ctx.getImageData(0, 0, w, h).data, w, h)
        try {
          localStorage.setItem(KEY(grpId), JSON.stringify(tiles))
        } catch {
          /* kept for this visit */
        }
        resolve(tiles)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = `https://api.scryfall.com/cards/arena/${grpId}?format=image&version=art_crop`
  }).finally(() => pending.delete(grpId))
  pending.set(grpId, p)
  return p
}

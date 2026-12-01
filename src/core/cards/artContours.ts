/**
 * Minimal line art from a card's art, traced at runtime: Scryfall's art crop is
 * read small, softened, and outlined where its brightness crosses a few levels
 * (marching squares), so the figure reads as a handful of contour lines. Only
 * the small brightness grid is kept (in this browser); the art is never stored
 * and the picture itself never shown.
 */

export const GRID_W = 112
export const GRID_H = 82
const KEY = (id: number) => `acl-contour-v2-${id}`
/** Lines shorter than this many cell steps are noise. */
const MIN_LINE = 14

/** Two passes of a 3×3 box blur over a `w` × `h` grid (soft shapes make calmer lines). Pure. */
export function blur(g: Float32Array, w: number, h: number, passes = 2): Float32Array {
  let src = g
  for (let p = 0; p < passes; p++) {
    const out = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += src[yy * w + xx]; n++ }
        }
        out[y * w + x] = s / n
      }
    }
    src = out
  }
  return src
}

/** The brightness that best splits subject from background (Otsu's method). Pure. */
export function otsu(g: Float32Array): number {
  const hist = new Array(256).fill(0)
  for (const v of g) hist[Math.max(0, Math.min(255, Math.round(v)))]++
  const total = g.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = 0, at = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB, mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > best) { best = between; at = t }
  }
  return at + 0.5
}

/** The levels to trace: the subject's outline first (Otsu), then one lighter detail level above it. */
export function levels(g: Float32Array): number[] {
  const main = otsu(g)
  const above = g.filter((v) => v > main)
  const detail = above.length ? otsu(above) : main + 30
  return [detail, main]
}

/**
 * One SVG path ("M…L…") per level: marching squares over the grid, each cell's
 * crossing segments placed by interpolation. Pure; coordinates in grid units.
 */
export function contours(g: Float32Array, w: number, h: number, lv: number[], minLength = 0): string[] {
  return lv.map((t) => {
    const parts: string[] = []
    const segs: number[][] = []
    const f = (n: number) => Math.round(n * 10) / 10
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const a = g[y * w + x], b = g[y * w + x + 1], c = g[(y + 1) * w + x + 1], d = g[(y + 1) * w + x]
        const idx = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (c > t ? 2 : 0) | (d > t ? 1 : 0)
        if (idx === 0 || idx === 15) continue
        const lerp = (p: number, q: number) => (p === q ? 0.5 : (t - p) / (q - p))
        const top = [x + lerp(a, b), y], right = [x + 1, y + lerp(b, c)], bottom = [x + lerp(d, c), y + 1], left = [x, y + lerp(a, d)]
        const seg = (p: number[], q: number[]) => segs.push([f(p[0]), f(p[1]), f(q[0]), f(q[1])])
        switch (idx) {
          case 1: case 14: seg(left, bottom); break
          case 2: case 13: seg(bottom, right); break
          case 3: case 12: seg(left, right); break
          case 4: case 11: seg(top, right); break
          case 5: seg(left, top); seg(bottom, right); break
          case 6: case 9: seg(top, bottom); break
          case 7: case 8: seg(left, top); break
          case 10: seg(top, right); seg(left, bottom); break
        }
      }
    }
    // Join the cell segments into lines, and drop the short scraps (noise in the art).
    for (const line of chain(segs)) {
      if (line.length - 1 < minLength) continue
      parts.push(`M${line[0][0]} ${line[0][1]}` + line.slice(1).map((p) => `L${p[0]} ${p[1]}`).join(''))
    }
    return parts.join('')
  })
}

/** Segments joined end to end into polylines. */
function chain(segs: number[][]): number[][][] {
  const key = (x: number, y: number) => `${x},${y}`
  const at = new Map<string, number[]>()
  segs.forEach((s, i) => {
    for (const k of [key(s[0], s[1]), key(s[2], s[3])]) at.set(k, [...(at.get(k) ?? []), i])
  })
  const used = new Uint8Array(segs.length)
  const lines: number[][][] = []
  const extend = (line: number[][], end: number[]) => {
    for (;;) {
      const next = (at.get(key(end[0], end[1])) ?? []).find((i) => !used[i])
      if (next == null) return
      used[next] = 1
      const s = segs[next]
      end = s[0] === end[0] && s[1] === end[1] ? [s[2], s[3]] : [s[0], s[1]]
      line.push(end)
    }
  }
  segs.forEach((s, i) => {
    if (used[i]) return
    used[i] = 1
    const fwd: number[][] = [[s[0], s[1]], [s[2], s[3]]]
    extend(fwd, [s[2], s[3]])
    const back: number[][] = []
    extend(back, [s[0], s[1]])
    lines.push([...back.reverse(), ...fwd])
  })
  return lines
}

function toB64(g: Float32Array): string {
  let s = ''
  for (const v of g) s += String.fromCharCode(Math.max(0, Math.min(255, Math.round(v))))
  return btoa(s)
}
function fromB64(b: string): Float32Array {
  const s = atob(b)
  const g = new Float32Array(s.length)
  for (let i = 0; i < s.length; i++) g[i] = s.charCodeAt(i)
  return g
}

const pending = new Map<number, Promise<string[] | null>>()

/** The card's line art (one path per level, in a GRID_W × GRID_H box), or null when the art can't be read. */
export function artContours(grpId: number): Promise<string[] | null> {
  try {
    const raw = localStorage.getItem(KEY(grpId))
    if (raw) {
      const g = fromB64(raw)
      if (g.length === GRID_W * GRID_H) return Promise.resolve(contours(g, GRID_W, GRID_H, levels(g), MIN_LINE))
    }
  } catch {
    /* read again */
  }
  const inflight = pending.get(grpId)
  if (inflight) return inflight
  const p = new Promise<string[] | null>((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') return resolve(null)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = GRID_W
        canvas.height = GRID_H
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, GRID_W, GRID_H)
        const px = ctx.getImageData(0, 0, GRID_W, GRID_H).data
        const lum = new Float32Array(GRID_W * GRID_H)
        for (let i = 0; i < lum.length; i++) lum[i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]
        const g = blur(lum, GRID_W, GRID_H, 3)
        try {
          localStorage.setItem(KEY(grpId), toB64(g))
        } catch {
          /* kept for this visit */
        }
        resolve(contours(g, GRID_W, GRID_H, levels(g), MIN_LINE))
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

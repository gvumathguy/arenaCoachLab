import { useEffect, useState } from 'react'
import '../../components/chip.css'
import './shell.css'

const EVERY_MS = 5 * 60_000

/** True when the deployed build (version.json) differs from the one running in this tab. Pure. */
export function isStale(running: string, deployed: unknown): boolean {
  const d = typeof deployed === 'object' && deployed && 'build' in deployed ? (deployed as { build: unknown }).build : null
  return typeof d === 'string' && d !== running
}

/**
 * A tab left open keeps running the version it loaded. Every few minutes, and
 * when the tab comes back, this checks version.json; if a newer build is live
 * it offers a reload (nothing reloads on its own: a sync or a chat may be going).
 */
export function NewVersion() {
  const [stale, setStale] = useState(false)
  useEffect(() => {
    if (typeof __BUILD_ID__ === 'undefined' || import.meta.env.DEV || import.meta.env.MODE === 'test') return
    let live = true
    const check = async () => {
      try {
        const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (r.ok && live && isStale(__BUILD_ID__, await r.json())) setStale(true)
      } catch {
        /* offline or not deployed: try later */
      }
    }
    const t = setInterval(check, EVERY_MS)
    const onVis = () => document.visibilityState === 'visible' && void check()
    document.addEventListener('visibilitychange', onVis)
    void check()
    return () => {
      live = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
  if (!stale) return null
  return (
    <div className="new-version" role="status">
      <span>A new version of Arena Coach is ready.</span>
      <button type="button" className="chip chip--sm connect__primary" onClick={() => location.reload()}>Reload</button>
    </div>
  )
}

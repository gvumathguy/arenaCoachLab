import { useEffect, useState } from 'react'
import { useServices } from '../../core/services/appServices'
import './sync.css'

/** Dropping Player.log anywhere on the page syncs it (the live website does the same). */
export function LogDropZone() {
  const { sync } = useServices()
  const [over, setOver] = useState(false)
  useEffect(() => {
    if (!sync.syncFiles) return
    let depth = 0
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setOver(true)
    }
    const leave = () => {
      depth = Math.max(0, depth - 1)
      if (depth === 0) setOver(false)
    }
    const overFn = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setOver(false)
      const files = [...(e.dataTransfer?.files ?? [])].filter((f) => /\.(log|txt)$/i.test(f.name))
      if (files.length) void sync.syncFiles?.(files)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', overFn)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', overFn)
      window.removeEventListener('drop', drop)
    }
  }, [sync])
  if (!over) return null
  return (
    <div className="drop-zone" aria-hidden="true">
      <p>Drop Player.log to sync</p>
    </div>
  )
}

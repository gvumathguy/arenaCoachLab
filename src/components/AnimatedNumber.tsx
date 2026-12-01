import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/**
 * Counts from the old value to the new one when it changes (state indication).
 * Screen readers and tests read the final value from the hidden copy; the moving copy is aria-hidden.
 */
export function AnimatedNumber({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(value)
  const from = useRef(value)

  useEffect(() => {
    if (reduce || from.current === value) {
      from.current = value
      setShown(value)
      return
    }
    const controls = animate(from.current, value, {
      duration: 0.6,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: setShown,
    })
    from.current = value
    return () => controls.stop()
  }, [value, reduce])

  return (
    <>
      <span className="visually-hidden">{format(value)}</span>
      <span aria-hidden="true">{format(shown)}</span>
    </>
  )
}

import { motion } from 'motion/react'
import type { ReactNode } from 'react'

/** Direction: +1 when going deeper in the flow, -1 when going back. */
const variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 24 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -24 }),
}

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className="page"
      variants={variants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  )
}

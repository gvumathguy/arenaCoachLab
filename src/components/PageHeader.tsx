import { useContext, type CSSProperties, type ReactNode } from 'react'
import { HeaderSlot } from './HeaderSlot'
import './pageHeader.css'

/** Preset washes for pages whose character is a mood rather than colors from the data. */
const TINT = {
  win: 'radial-gradient(60% 100% at 15% 0%, var(--win), transparent 70%)',
  loss: 'radial-gradient(60% 100% at 15% 0%, var(--loss), transparent 70%)',
  brass: 'radial-gradient(55% 100% at 18% 0%, var(--brass), transparent 70%)',
  petrol: 'radial-gradient(55% 100% at 18% 0%, var(--petrol), transparent 70%)',
} as const

/**
 * Every page's header: nav above, the title, a subtitle under it (never a label
 * above it), and room for one accent drawn from the page's own information: a
 * wash in its colors or mood, a piece of art on the right, and a row below.
 */
export function PageHeader({ title, sub, lede, nav, wash, tint, art, backdrop, actions, sync = true, children, className }: {
  title: ReactNode
  sub?: ReactNode
  lede?: ReactNode
  nav?: ReactNode
  /** A CSS background (radial gradients from the page's colors). */
  wash?: string
  tint?: keyof typeof TINT
  /** Decoration at the right, behind the actions. */
  art?: ReactNode
  /** A full-width piece behind the whole header (the dashboard's field of games, a format's ribbons). */
  backdrop?: ReactNode
  /** What sits at the right. Without it, the header carries what the app shell put in `HeaderSlot`: Sync, as every section's header does in the live app. */
  actions?: ReactNode
  /** False: nothing from the shell at the right (no Sync). */
  sync?: boolean
  children?: ReactNode
  className?: string
}) {
  const bg = wash ?? (tint ? TINT[tint] : undefined)
  const slot = useContext(HeaderSlot)
  const right = actions ?? (sync ? slot : null)
  return (
    <header className={`phead ${bg ? 'has-wash' : ''} ${className ?? ''}`} style={bg ? ({ ['--phead-wash' as string]: bg } as CSSProperties) : undefined}>
      <span className="phead__wash" aria-hidden="true" />
      {backdrop && <span className="phead__backdrop" aria-hidden="true">{backdrop}</span>}
      {art && <span className="phead__art" aria-hidden="true">{art}</span>}
      <div className="phead__main">
        {nav}
        <h1 className="phead__title">{title}</h1>
        {sub && <p className="phead__sub">{sub}</p>}
        {lede && <p className="phead__lede">{lede}</p>}
        {children}
      </div>
      {right && <div className="phead__actions">{right}</div>}
    </header>
  )
}

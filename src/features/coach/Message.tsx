import { Icon } from '../shell/Icon'
import { motion } from 'motion/react'

export interface ChatMessage {
  id: number
  from: 'me' | 'coach'
  text: string
}

/** Messages rise in from where they're sent: yours from the input (bottom right), the coach's from the left. */
export function Message({ message }: { message: ChatMessage }) {
  const mine = message.from === 'me'
  return (
    <motion.li
      className={`msg ${mine ? 'msg--me' : 'msg--coach'}`}
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', duration: 0.4, bounce: 0.15 }}
      style={{ transformOrigin: mine ? 'bottom right' : 'bottom left' }}
    >
      {!mine && <span className="msg__av" aria-hidden="true"><Icon name="coach" size={18} /></span>}
      <span className="msg__text">
        <span className="visually-hidden">{mine ? 'You: ' : 'Coach: '}</span>
        {message.text}
      </span>
    </motion.li>
  )
}

import { useId, type ReactNode } from 'react'
import { noteTitle, type LadderMatchNote } from '../../../core/ladders/matchNote'
import type { LadderMatch } from '../../../core/models'
import { noteLook, type NoteLook } from './memberShared'

/** A small either-or choice (who won, the score): radio buttons drawn as one segmented control. */
export function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const name = useId()
  return (
    <fieldset className="ladder-choice">
      <legend>{legend}</legend>
      <div className="ladder-choice__row">
        {options.map((o) => (
          <label key={o.value} className="ladder-choice__opt">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}


const MARKS: Record<NoteLook, ReactNode> = {
  counts: <path d="M4 10.5l4 4 8-9" />,
  waiting: <><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 2.5" /></>,
  disputed: <><path d="M10 4v8" /><path d="M10 15.5v.5" /></>,
  out: <><circle cx="10" cy="10" r="7" /><path d="M5 15L15 5" /></>,
}
/** The verdict's mark, drawn in the app's line-icon style. */
export function NoteMark({ look }: { look: NoteLook }) {
  return (
    <span className={`ladder-mark ladder-mark--${look}`} aria-hidden="true">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{MARKS[look]}</svg>
    </span>
  )
}

/** The box at the top of a match popout: counts or not, and why. */
export function NotePanel({ note, match }: { note: LadderMatchNote; match?: LadderMatch }) {
  const look = noteLook(note, match)
  return (
    <div className={`ladder-why ladder-why--${look}`}>
      <NoteMark look={look} />
      <div>
        <h3 className="ladder-why__h">{noteTitle(note)}</h3>
        <p className="ladder-why__p">{note.why}</p>
      </div>
    </div>
  )
}

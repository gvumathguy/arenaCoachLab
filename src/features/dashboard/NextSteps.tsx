import type { Step } from '../../core/analysis/advice'

const TONE: Record<Step['tone'], string> = { fix: 'Fix', watch: 'Watch', good: 'Keep' }

export function NextSteps({ steps }: { steps: Step[] }) {
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Next steps</h2>
      <ul className="steps">
        {steps.map((s) => (
          <li key={s.title} className={`step step--${s.tone}`}>
            <span className="step__tone">{TONE[s.tone]}</span>
            <div><p className="step__title">{s.title}</p><p className="step__body">{s.body}</p></div>
          </li>
        ))}
      </ul>
    </div>
  )
}

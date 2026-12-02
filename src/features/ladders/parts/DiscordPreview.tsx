import { Fragment, type ReactNode } from 'react'
import { sanitize } from '../../../core/coachQuota'
import { discordMessage, fallbackRecap, ladderOutcome } from '../../../core/ladders/rules'
import type { Ladder } from '../../../core/models'

interface Embed {
  title?: string
  description?: string
  fields?: { name: string; value: string }[]
  footer?: { text: string }
}

/** Discord's `**bold**`, shown as bold (the rest is plain text; nothing here is HTML). */
function bold(text: string): ReactNode {
  return sanitize(text, 4000).split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>))
}

/**
 * The season-over message the live app posts to its results channel, built by
 * the same message builder and shown as it would read. A preview: the Lab has
 * no server, so nothing is sent anywhere.
 */
export function DiscordPreview({ ladder, link }: { ladder: Ladder; link: string }) {
  const outcome = ladderOutcome(ladder, ladder.players, ladder.matches)
  const msg = discordMessage(ladder, outcome, fallbackRecap(ladder, outcome), link) as { content: string; embeds: Embed[] }
  const embed = msg.embeds[0]
  const id = `discord-${ladder.id}`
  return (
    <section className="panel-card" aria-labelledby={id}>
      <h2 className="panel-card__h" id={id}>Discord recap preview</h2>
      <p className="muted ldiscord__note">
        What the live app posts to its results channel when a season ends. Preview only: nothing is posted from here.
        {outcome.played === 0 && ' The live app posts no recap when no match counted.'}
      </p>
      <div className="ldiscord">
        <p className="ldiscord__content">{bold(msg.content)}</p>
        <div className="ldiscord__embed">
          <p className="ldiscord__title">{sanitize(embed.title ?? '', 256)}</p>
          {(embed.description ?? '').split(/\n{2,}/).filter(Boolean).map((para, i) => <p key={i} className="ldiscord__para">{bold(para)}</p>)}
          <dl className="ldiscord__fields">
            {(embed.fields ?? []).map((f) => (
              <div key={f.name} className={f.name === 'Final standings' ? 'ldiscord__field ldiscord__field--wide' : 'ldiscord__field'}>
                <dt>{f.name}</dt>
                <dd>{f.value.split('\n').map((line, i) => <span key={i} className="ldiscord__line">{bold(line)}</span>)}</dd>
              </div>
            ))}
          </dl>
          {embed.footer && <p className="ldiscord__footer">{sanitize(embed.footer.text, 300)}</p>}
        </div>
      </div>
    </section>
  )
}

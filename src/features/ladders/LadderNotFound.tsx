import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'

/** A ladder (or player) that went away while its page was open: say so, with a way back. */
export function LadderNotFound({ title = 'Ladder not found', back = '/app/ladders', backLabel = 'Ladders' }: { title?: string; back?: string; backLabel?: string }) {
  return (
    <section className="container fmt">
      <Link className="matchp__back" to={back}><span aria-hidden="true">←</span> {backLabel}</Link>
      <PageHeader title={title} lede="It may have been deleted, or you left it." />
    </section>
  )
}

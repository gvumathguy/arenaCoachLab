// Temporary section pages: each is replaced by its real screen in a later task.
import { useParams } from 'react-router'
import { useServices } from '../core/services/appServices'

const Page = ({ title }: { title: string }) => <section className="container"><h1>{title}</h1></section>

export const LaddersStub = () => <Page title="Ladders" />
export function LadderStub() {
  const { ladderId = '' } = useParams()
  return <Page title={useServices().ladders.get(ladderId)?.name ?? 'Ladder'} />
}
export const PlayerStub = () => <Page title="Player" />
export const ExportStub = () => <Page title="Export" />
export const OverlayStub = () => <Page title="Overlay" />
export const SettingsStub = () => <Page title="Settings" />
export const TutorialStub = () => <Page title="Set up Arena Coach" />

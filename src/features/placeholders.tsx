// Temporary section pages: each is replaced by its real screen in a later task.
import { useParams } from 'react-router'
import { useServices } from '../core/services/appServices'

const Page = ({ title }: { title: string }) => <section className="container"><h1>{title}</h1></section>

export const AnalysisStub = () => <Page title="Analysis" />
export const ConstructedStub = () => <Page title="Constructed" />
export const LimitedStub = () => <Page title="Limited" />
export const RunStub = () => <Page title="Limited run" />
export const BrawlStub = () => <Page title="Brawl" />
export const CommanderStub = () => <Page title="Commander" />
export const LaddersStub = () => <Page title="Ladders" />
export function LadderStub() {
  const { ladderId = '' } = useParams()
  return <Page title={useServices().ladders.get(ladderId)?.name ?? 'Ladder'} />
}
export const PlayerStub = () => <Page title="Player" />
export const MatchStub = () => <Page title="Match" />
export const ExportStub = () => <Page title="Export" />
export const OverlayStub = () => <Page title="Overlay" />
export const SettingsStub = () => <Page title="Settings" />
export const TutorialStub = () => <Page title="Set up Arena Coach" />
export const BrainStub = () => <Page title="Brain" />

import { useNavigate } from 'react-router'
import { useServices } from '../../core/services/appServices'
import { LadderFormSheet } from './parts/LadderForm'

/** Create a ladder (the live app's "Create a ladder"): the full form, then the new ladder's page. */
export function CreateLadderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ladders } = useServices()
  const navigate = useNavigate()
  return (
    <LadderFormSheet
      open={open}
      onClose={onClose}
      onSave={async (input) => {
        const id = await ladders.create(input)
        onClose()
        // The ladder page says it once it opens (parts/Manage reads this).
        const said = input.requireDecklist ? 'Ladder created. Send your decklist to play on it.' : 'Ladder created. Share it so players can join.'
        navigate(`/app/ladders/${id}`, { state: { ladderSaid: said } })
      }}
    />
  )
}

import { Sheet } from '../../../components/Sheet'

export interface Asking {
  title: string
  body: string
  /** The button that goes ahead (the live app's word). */
  action: string
  /** Deleting or removing: the button is marked as such. */
  danger?: boolean
  go: () => void
}

/** "Are you sure?" before an organizer's action that can't be taken back (null: closed). */
export function ConfirmSheet({ asking, onClose }: { asking: Asking | null; onClose: () => void }) {
  return (
    <Sheet open={!!asking} title={asking?.title ?? ''} onClose={onClose}>
      {asking && (
        <>
          <p className="lconfirm__body">{asking.body}</p>
          <div className="sheet__actions">
            <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
            <button type="button" className={`chip chip--sm ${asking.danger ? 'settings__yes' : 'connect__primary'}`} onClick={() => { onClose(); asking.go() }}>{asking.action}</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

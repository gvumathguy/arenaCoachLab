import { describe, expect, it } from 'vitest'
import { firstSyncSteps, type SetupFacts } from './firstSync'
import { syncProblemText, syncWarning } from './syncProblems'

const steps = (f: SetupFacts = {}) => firstSyncSteps(f)
const by = (f: SetupFacts, id: string) => steps(f).find((s) => s.id === id)!
const states = (f: SetupFacts) => steps(f).map((s) => `${s.id}:${s.state}`)

describe('first-sync checklist (live app: firstSyncSteps)', () => {
  it('a new player on Chrome: the computer is done and connecting the folder is next; five steps once it is connected', () => {
    expect(states({})).toEqual(['computer:done', 'folder:current', 'detailed:todo', 'games:todo'])
    expect(states({ connected: true, folderName: 'MTGA' })).toEqual(['computer:done', 'folder:done', 'log:done', 'detailed:current', 'games:todo'])
    const folder = by({}, 'folder')
    expect(folder.title).toBe('Connect Arena’s log folder')
    expect(folder.action).toBe('connect')
    expect(folder.fix).toContain('paste the path into the address bar')
    expect(by({}, 'computer').detail).toBe('Windows PC with a browser that can connect a folder.')
  })

  it('a Mac is told about Documents › MTGA Logs', () => {
    const folder = by({ mac: true }, 'folder')
    expect(folder.title).toBe('Connect your Documents › MTGA Logs folder')
    expect(folder.fix).toContain('launch option')
    expect(by({ mac: true }, 'computer').detail).toBe('Mac with a browser that can connect a folder.')
  })

  it('a phone: one failed step that sends the player to their computer, no folder step', () => {
    const s = steps({ phone: true })
    expect(s[0]).toMatchObject({ id: 'computer', state: 'failed', title: 'Open Arena Coach on your computer' })
    expect(s.some((x) => x.id === 'folder')).toBe(false)
  })

  it('a browser that can’t connect a folder: failed with how to switch, until games arrive by upload', () => {
    const c = by({ folderSupported: false }, 'computer')
    expect(c).toMatchObject({ state: 'failed', title: 'Use Google Chrome or Microsoft Edge', action: 'openInChrome' })
    expect(c.fix).toContain('Auto-sync needs Google Chrome')
    const done = by({ folderSupported: false, games: 2 }, 'computer')
    expect(done.state).toBe('done')
    expect(done.action).toBeUndefined()
  })

  it('a folder that needs "Allow" again, is blocked, or stuck: failed, with Reconnect and its own fix', () => {
    const again = by({ needsReconnect: true, folderName: 'MTGA' }, 'folder')
    expect(again).toMatchObject({ state: 'failed', action: 'reconnect' })
    expect(again.detail).toContain('needs your OK again for “MTGA”')
    expect(again.fix).toBe('Click “Reconnect”, then “Allow” in Chrome’s box.')
    const blocked = by({ needsReconnect: true, denied: true, folderName: 'MTGA' }, 'folder')
    expect(blocked.detail).toContain('blocked')
    expect(blocked.fix).toContain('pick the folder again')
    const stuck = by({ needsReconnect: true, stuck: true, folderName: 'MTGA' }, 'folder')
    expect(stuck.detail).toContain('stopped answering')
    expect(stuck.fix).toContain('quit Chrome completely')
  })

  it('a connected folder with no Player.log: the log step fails with what to check', () => {
    const win = by({ connected: true, noLog: true, folderName: 'Stuff' }, 'log')
    expect(win).toMatchObject({ state: 'failed', action: 'connect', detail: 'There’s no Player.log in “Stuff” yet.' })
    expect(win.fix).toContain('Open Arena once')
    expect(by({ connected: true, noLog: true, mac: true, folderName: 'MTGA Logs' }, 'log').fix).toContain('launch option')
    const failed = by({ connected: true, syncError: 'Disk on fire', folderName: 'MTGA' }, 'log')
    expect(failed).toMatchObject({ state: 'failed', action: 'checkAgain', detail: 'Disk on fire' })
  })

  it('Detailed Logs off: failed with the exact steps and Check again; unknown and next: Show me how', () => {
    const base = { connected: true, folderName: 'MTGA' }
    expect(by({ ...base, detailedLogs: false }, 'detailed')).toMatchObject({ state: 'failed', action: 'checkAgain' })
    expect(by({ ...base, detailedLogs: false }, 'detailed').fix).toContain('Detailed Logs (Plugin Support)')
    expect(by(base, 'detailed')).toMatchObject({ state: 'current', action: 'howTo' })
    expect(by({ ...base, detailedLogs: true }, 'detailed').state).toBe('done')
  })

  it('with Detailed Logs on, playing a game is next; with games everything is done', () => {
    const ready = { connected: true, folderName: 'MTGA', detailedLogs: true }
    const next = by(ready, 'games')
    expect(next.state).toBe('current')
    expect(next.fix).toBeUndefined()
    expect(next.detail).toContain('Finish one game in Arena')
    const done = steps({ ...ready, games: 1 })
    expect(done.every((s) => s.state === 'done')).toBe(true)
    expect(done.at(-1)!.detail).toBe('1 game synced. You’re all set.')
    expect(by({ ...ready, games: 12 }, 'games').detail).toBe('12 games synced. You’re all set.')
  })

  it('games in mean the log and Detailed Logs steps are done, whatever the last read said', () => {
    const s = steps({ connected: true, folderName: 'MTGA', noLog: true, detailedLogs: false, games: 3 })
    expect(s.map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'done'])
  })

  it('names from the folder are cleaned before they are shown', () => {
    expect(by({ connected: true, folderName: 'MT\u0007GA' }, 'folder').detail).toContain('Connected: MTGA.')
  })
})

describe('a blocked folder reads differently from "needs one click"', () => {
  it('has its own title, and its own standing warning', () => {
    const t = syncProblemText('denied', { folder: 'MTGA' })
    expect(t.title).toBe('Couldn’t open your saved log location')
    expect(t.body).toContain('“MTGA”')
    expect(t.body).toContain('Pick it again')
    expect(syncWarning({ folderState: 'ok', problem: 'denied', folder: 'MTGA' })).toContain('blocked')
    expect(syncWarning({ folderState: 'ok', problem: 'needs-permission', folder: 'MTGA' })).toBe('')
  })
})

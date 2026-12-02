import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import { detectOs, findLogFolder, InMemoryLogSource, LOG_PATHS } from '../../core/services/logSource'
import { FolderGuide } from './FolderGuide'

/** A pretend folder tree: names → subfolders; `log` marks a folder holding Player.log. */
type Tree = { log?: boolean; dirs?: Record<string, Tree> }
interface Dir { name: string; getFileHandle(n: string): Promise<unknown>; getDirectoryHandle(n: string): Promise<Dir> }
const dir = (name: string, t: Tree): Dir => ({
  name,
  getFileHandle: async (n) => {
    if (n === 'Player.log' && t.log) return {}
    throw new Error('not found')
  },
  getDirectoryHandle: async (n) => {
    const d = t.dirs?.[n]
    if (!d) throw new Error('not found')
    return dir(n, d)
  },
})

describe('finding the log folder', () => {
  const mtga: Tree = { log: true }
  it('takes the folder picked, or the MTGA folder a level or three down', async () => {
    expect((await findLogFolder(dir('MTGA', mtga)))?.name).toBe('MTGA')
    expect((await findLogFolder(dir('Wizards Of The Coast', { dirs: { MTGA: mtga } })))?.name).toBe('MTGA')
    expect((await findLogFolder(dir('LocalLow', { dirs: { 'Wizards Of The Coast': { dirs: { MTGA: mtga } } } })))?.name).toBe('MTGA')
    expect((await findLogFolder(dir('Documents', { dirs: { 'MTGA Logs': mtga } })))?.name).toBe('MTGA Logs')
    expect(await findLogFolder(dir('Pictures', {}))).toBeNull()
  })
  it('knows the computer', () => {
    expect(detectOs({ userAgentData: { platform: 'Windows' } })).toBe('windows')
    expect(detectOs({ platform: 'MacIntel' })).toBe('mac')
    expect(detectOs({ platform: 'Linux x86_64', userAgent: 'X11' })).toBe('other')
  })
})

class Picker extends InMemoryLogSource {
  calls: unknown[] = []
  canPickFolder = () => true
  pickFolder = async (o?: unknown): Promise<'ok' | 'cancelled' | 'no-log' | 'unsupported'> => {
    this.calls.push(o)
    return 'no-log'
  }
}

const renderGuide = (os: 'windows' | 'mac') => {
  const logs = new Picker()
  render(<ServicesProvider services={{ ...createFakeServices(), logs }}><FolderGuide os={os} /></ServicesProvider>)
  return logs
}

describe('folder guide', () => {
  it('Windows: the exact path to paste, then the picker', async () => {
    const logs = renderGuide('windows')
    const g = screen.getByRole('region', { name: 'Find the MTGA folder' })
    expect(within(g).getByText(LOG_PATHS.windows)).toBeInTheDocument()
    expect(g).toHaveTextContent('address bar')
    await userEvent.click(within(g).getByRole('button', { name: 'Open the folder picker' }))
    expect(logs.calls).toEqual([{}])
    // A folder without Player.log is kept (auto-sync picks the log up later); the guide says what is missing.
    const status = await within(g).findByRole('status')
    expect(status).toHaveTextContent('Arena hasn’t written a game log there yet')
    expect(status).toHaveTextContent('Wrong folder? Paste the path above into the picker’s address bar.')
  })
  it('Mac: explains Library is blocked, offers upload and the -logFile route starting in Documents', async () => {
    const logs = renderGuide('mac')
    const g = screen.getByRole('region', { name: 'Find the MTGA folder' })
    expect(g).toHaveTextContent('Chrome doesn’t let websites open folders there')
    expect(within(g).getByText(LOG_PATHS.macLogFileOption)).toBeInTheDocument()
    await userEvent.click(within(g).getByRole('button', { name: 'Open the folder picker' }))
    expect(logs.calls).toEqual([{ startIn: 'documents' }])
  })
})

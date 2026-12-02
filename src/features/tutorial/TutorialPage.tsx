import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { sanitize } from '../../core/coachQuota'
import { AUTO_SYNC_PLACE } from '../../core/firstSync'
import { DETAILED_LOGS, FIRST_GAMES } from '../../core/firstGames'
import { useLogFolder, useLogSource, useServices, useSettings } from '../../core/services/appServices'
import { LOG_PATHS, detectOs } from '../../core/services/logSource'
import type { SyncService } from '../../core/services/syncService'
import { syncProblemText } from '../../core/syncProblems'
import { useIsMobile } from '../../hooks/useIsMobile'
import { CopyPath, FolderGuide, useConnectFolder } from '../sync/FolderGuide'
import { FirstSyncChecklist } from '../sync/FirstSyncChecklist'
import '../../components/button.css'
import '../../components/chip.css'
import '../sync/sync.css'
import './tutorial.css'

export const TUTORIAL_STEPS = 6

/** Shown in the tutorial once a log folder is connected. */
export const TUTORIAL_AUTO_SYNC_ON = `Auto-sync is now on. New games arrive when a match ends, while this tab is open. You can turn it off or change the folder in ${AUTO_SYNC_PLACE}.`

function Title({ title, sub }: { title: string; sub: string }) {
  const h = useRef<HTMLHeadingElement>(null)
  // A new step starts at its title (keyboard and screen readers follow Next).
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  return (
    <header className="tutorial__title">
      <h1 ref={h} tabIndex={-1}>{title}</h1>
      <p className="muted">{sub}</p>
    </header>
  )
}

const Points = ({ children }: { children: ReactNode }) => <ol className="tutorial__points">{children}</ol>

// ---------------------------------------------------------------- 1

function WelcomeStep() {
  return (
    <>
      <Title title="Welcome to Arena Coach" sub="Arena Coach turns your Arena games into stats and tips for your decks. Setup takes about a minute." />
      <div className="tutorial__card tutorial__card--warn">
        <h2>Syncing works on a PC or Mac only</h2>
        <p>Arena saves the game log Arena Coach reads only on Windows and Mac computers. Games played on a phone or tablet can’t be synced, because those devices don’t keep the log. You can still open your stats on any device once you’ve synced from a computer.</p>
      </div>
      <div className="tutorial__card">
        <h2>Free, with optional plans</h2>
        <p>Syncing, your dashboard, your decks and every match are free. Plans add deeper analysis, the draft overlay on every pick, more Coach questions, no ads and exports of your data.</p>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- 2

function DetailedLogsStep() {
  return (
    <>
      <Title title="Turn on Detailed Logs in Arena" sub="Arena Coach reads Arena’s game log (Player.log). Arena only records your games there when this is on." />
      <Points>
        <li>In Arena, open Options (the gear) › Account.</li>
        <li>Turn on “Detailed Logs (Plugin Support)”.</li>
        <li>Restart Arena.</li>
      </Points>
      {/* A picture of Arena's Account options, not a control. */}
      <div className="tutorial__mock" role="img" aria-label="Arena’s Options › Account, with Detailed Logs (Plugin Support) ticked">
        <p className="tutorial__mock-h" aria-hidden="true">Options › Account</p>
        <p className="tutorial__mock-row" aria-hidden="true"><span className="tutorial__box" />Hide alternate art styles</p>
        <p className="tutorial__mock-row is-on" aria-hidden="true">
          <span className="tutorial__box is-on"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M3.5 8.4l3 3 6-6.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          Detailed Logs (Plugin Support)
        </p>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- 3

const matches = (n: number) => `${n} match${n === 1 ? '' : 'es'}`

/** What the first sync found, in the tutorial's words; `ok` when setup can move on. */
function syncResult(sync: SyncService, o: { folder: string; mac: boolean; auto: boolean }): { ok: boolean; text: string } {
  const p = sync.problem
  if (!p) return { ok: true, text: `Found ${matches(sync.report?.games ?? sync.lastAdded)}. You’re all set.${o.auto ? ` ${TUTORIAL_AUTO_SYNC_ON}` : ''}` }
  if (p === 'empty') return { ok: true, text: FIRST_GAMES.noMatches }
  if (p === 'no-detailed-logs') return { ok: false, text: `That log has no game data: Detailed Logs is off. ${DETAILED_LOGS.how} Play a game, then Sync.` }
  if (p === 'needs-permission') return { ok: false, text: 'Arena Coach needs to read your log. Press Connect and choose Allow.' }
  if (p === 'no-source') return { ok: false, text: 'That didn’t look like Arena’s Player.log. Press Upload log and pick Player.log.' }
  const t = syncProblemText(p, { folder: o.folder, mac: o.mac, detail: sync.problemDetail })
  return { ok: false, text: `${t.title}. ${t.body}` }
}

function SyncStep({ onConnected }: { onConnected: () => void }) {
  const { logs, sync } = useServices()
  const kind = useLogSource()
  const folder = useLogFolder()
  const connect = useConnectFolder()
  const mobile = useIsMobile()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const mac = detectOs() === 'mac'
  const canFolder = logs.canPickFolder()
  const moveOn = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(moveOn.current), [])

  async function run(work: () => Promise<{ ok: boolean; text: string }>) {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      const r = await work()
      setNote(r.text)
      // Connected: on to what the player will see (a moment to read the result first).
      if (r.ok) moveOn.current = setTimeout(onConnected, 1500)
    } finally {
      setBusy(false)
    }
  }

  /** Chrome / Edge: pick the folder, then a first sync, and say what it found. */
  const connectFolder = () => run(async () => {
    const r = await connect(mac ? 'documents' : undefined)
    switch (r.result) {
      case 'ok':
        await sync.sync()
        return syncResult(sync, { folder: logs.folderName?.() ?? '', mac, auto: true })
      case 'no-log':
        await sync.sync()
        return { ok: true, text: `${FIRST_GAMES.noLog(sanitize(logs.folderName?.() || 'MTGA', 80), mac)} ${TUTORIAL_AUTO_SYNC_ON}` }
      case 'cancelled':
        return { ok: false, text: mac ? 'No folder chosen. Press Connect and pick Documents › MTGA Logs.' : 'No folder chosen. Press Connect and pick the MTGA folder (you can paste the path above).' }
      case 'stuck':
        return { ok: false, text: 'Chrome picked the folder but didn’t answer when asked to read it. Quit Chrome completely, open it again and press Connect, or use Upload log.' }
      default:
        return { ok: false, text: mac ? 'Chrome can’t open that folder (it blocks folders inside Library). Use the launch option above, or Upload log below.' : 'The browser didn’t allow that folder. Try again, or use Upload log.' }
    }
  })

  const upload = (files: File[]) => run(async () => {
    await sync.syncFiles?.(files)
    return syncResult(sync, { folder: '', mac, auto: false })
  })

  const uploadButton = (primary: boolean) => (
    <button type="button" className={primary ? 'btn btn--primary tutorial__wide' : 'chip chip--sm'} disabled={busy} onClick={() => input.current?.click()}>Upload log</button>
  )
  const connectButton = (label: string) => (
    <button type="button" className="btn btn--primary tutorial__wide" disabled={busy} aria-busy={busy} onClick={() => void connectFolder()}>{label}</button>
  )

  let sub: string
  let body: ReactNode
  if (mobile) {
    sub = 'Arena’s game log is on the computer where you play.'
    body = <Points><li>Open Arena Coach on that computer, sign in with this account and connect the log there. Your stats then show up here too.</li></Points>
  } else if (canFolder && !mac) {
    sub = 'Connect the MTGA folder once. After that, new games sync by themselves when a match ends.'
    body = <><FolderGuide os="windows" picker={false} />{connectButton('Connect the MTGA folder')}</>
  } else if (canFolder) {
    sub = 'On a Mac, Arena’s log needs to move to a folder Chrome can open. You only do this once.'
    body = (
      <>
        <FolderGuide os="mac" picker={false} />
        {connectButton('Connect log folder')}
        <h2 className="tutorial__h2">Or upload your log after you play</h2>
        {uploadButton(false)}
      </>
    )
  } else {
    sub = 'This browser can’t connect a folder. After you play, upload Arena’s game log (Player.log).'
    body = (
      <>
        <p>Where the log is: <CopyPath path={mac ? LOG_PATHS.mac : LOG_PATHS.windows} /></p>
        {uploadButton(true)}
        <p className="muted tutorial__small">Tip: Chrome or Edge can connect the folder and sync by themselves.</p>
      </>
    )
  }
  return (
    <>
      <Title title="Connect Arena’s game log" sub={sub} />
      {body}
      <input
        ref={input}
        type="file"
        accept=".log,.txt,text/plain"
        multiple
        hidden
        data-testid="log-upload-tutorial"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void upload(files)
        }}
      />
      {!mobile && kind === 'folder' && folder.name && (
        <p className="tutorial__connected">
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor" /><path d="M5.8 10.4l2.8 2.8 5.6-6" fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>Connected: {sanitize(folder.name, 80)}</span>
        </p>
      )}
      <p className="tutorial__note" role="status" data-testid="tutorial-connect-note">{note}</p>
      <p className="muted tutorial__small">Your log is read in this browser and never uploaded.</p>
    </>
  )
}

// ---------------------------------------------------------------- 4

const TILES: readonly [string, string][] = [
  ['Record & win rate', 'Overall and month by month.'],
  ['Matchups', 'Your record against each deck type.'],
  ['Win % on the play / draw', 'How often you win going first, and going second.'],
  ['Mulligans', 'Results after keeping 7, 6 or fewer.'],
  ['Mana screw & flood', 'How often lands decide the game.'],
  ['Card impact', 'Win rate when drawn, cast or in your opening hand.'],
  ['Threats & trades', 'Their problem cards and how your removal trades.'],
  ['Game length & pace', 'How fast you win and lose.'],
  ['Sideboarding', 'Your plans by matchup and how they work.'],
  ['Match timelines', 'Turn by turn, with tempo swings marked.'],
  ['Deck changes', 'What you changed and how it went after.'],
  ['Deck changes to try', 'Cards to add, cut or keep for each deck.'],
]

function TrackStep() {
  return (
    <>
      <Title title="What you’ll see" sub="Every game you play adds to these, for each deck and overall." />
      <ul className="tutorial__tiles" aria-label="What Arena Coach tracks">
        {TILES.map(([title, line]) => (
          <li key={title}><strong>{title}</strong><span>{line}</span></li>
        ))}
      </ul>
      <div className="tutorial__card">
        <h2>Better data, better advice</h2>
        <p>Arena Coach learns from your games. Suggestions, stats and Coach answers are only as good as the data behind them, so the more you play and sync, the sharper they get. Early numbers from a handful of games can swing a lot.</p>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- 5

function SuggestionsStep() {
  // The example opened: it shows, in place, where a real one would take you.
  const [open, setOpen] = useState(false)
  return (
    <>
      <Title title="Reading tips" sub="The color and the word above each tip show how much it matters." />
      <ul className="tutorial__tones">
        <li className="is-good"><i aria-hidden="true" /><strong>Keep</strong><span>working well, keep it up</span></li>
        <li className="is-watch"><i aria-hidden="true" /><strong>Watch</strong><span>worth watching</span></li>
        <li className="is-fix"><i aria-hidden="true" /><strong>Fix</strong><span>costing you games, fix this first</span></li>
      </ul>
      <h2 className="tutorial__h2">Example</h2>
      <button type="button" className="tutorial__example" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="tutorial__example-tone">Fix</span>
        <strong>Add a land</strong>
        <span className="tutorial__example-body">Screwed in 31% of games (you play 3.4 lands a game on average).</span>
      </button>
      {open && <p className="tutorial__small">In the app, this opens the Mana section for that deck: how often you had too few or too many lands, game by game.</p>}
      <p>Tap any tip or number to see the details behind it.</p>
    </>
  )
}

// ---------------------------------------------------------------- 6

function StartStep({ onFinish }: { onFinish: () => void }) {
  const mobile = useIsMobile()
  const ready = useLogSource() === 'folder'
  return (
    <>
      <Title
        title="You’re ready"
        sub={mobile
          ? 'Connect Arena’s game log on the computer where you play, then check back here.'
          : ready
            ? 'Play a game in Arena. It shows up on your dashboard when the match ends.'
            : 'Play a game, then press Sync on the dashboard to connect or upload Arena’s game log.'}
      />
      {/* Where each setup step stands, live. */}
      {!mobile && <FirstSyncChecklist showTitle={false} />}
      <button type="button" className="btn btn--primary tutorial__wide" onClick={onFinish}>Go to my dashboard</button>
      <p className="muted tutorial__small">You can replay this from Settings › Show setup tutorial.</p>
    </>
  )
}

/**
 * The first-run walkthrough (live app: features/tutorial): what Arena Coach
 * does, Detailed Logs, connecting the log on this device with the result,
 * what it tracks, how to read tips, and where setup stands. Opens by itself
 * once per browser (see AppRoutes); replay from Settings. Next / Back, or a
 * dot per step.
 */
export function TutorialPage() {
  const { settings } = useServices()
  const unseen = useSettings().showTutorial
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  // Shown: it doesn't open by itself again in this browser.
  useEffect(() => {
    if (unseen) settings.set({ showTutorial: false })
  }, [unseen, settings])
  const last = step === TUTORIAL_STEPS - 1
  const finish = () => navigate('/app')
  const steps = [
    <WelcomeStep key={0} />,
    <DetailedLogsStep key={1} />,
    <SyncStep key={2} onConnected={() => setStep((s) => (s === 2 ? 3 : s))} />,
    <TrackStep key={3} />,
    <SuggestionsStep key={4} />,
    <StartStep key={5} onFinish={finish} />,
  ]
  return (
    <section className="container tutorial" aria-label="Setup tutorial">
      <div className="tutorial__top">
        <p className="tutorial__count">Welcome · {step + 1} of {TUTORIAL_STEPS}</p>
        {!last && <button type="button" className="connect__link" onClick={finish}>Skip</button>}
      </div>
      <div className="tutorial__step" key={step}>{steps[step]}</div>
      <nav className="tutorial__nav" aria-label="Tutorial steps">
        <span className="tutorial__side">
          {step > 0 && <button type="button" className="chip chip--sm" onClick={() => setStep(step - 1)}>Back</button>}
        </span>
        <span className="tutorial__dots">
          {Array.from({ length: TUTORIAL_STEPS }, (_, i) => (
            <button key={i} type="button" className="tutorial__dot" aria-label={`Step ${i + 1} of ${TUTORIAL_STEPS}`} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}><i /></button>
          ))}
        </span>
        <span className="tutorial__side tutorial__side--end">
          {!last && <button type="button" className="btn btn--primary" onClick={() => setStep(step + 1)}>Next</button>}
        </span>
      </nav>
    </section>
  )
}

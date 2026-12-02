import { safetyCheck } from '../coachQuota'

export interface SupportMessage {
  from: 'me' | 'support'
  text: string
}

/**
 * The help chat (live: the supportChat function, Claude with the help pages).
 * The conversation lives only on the page: it goes with each message and is never stored.
 */
export interface SupportService {
  /** Messages a day. */
  readonly limit: number
  ask(history: SupportMessage[], question: string): Promise<{ reply: string; refused: boolean }>
}

const ANSWERS: [RegExp, string][] = [
  [/detailed|plugin|no (games|data)|empty/i, 'Turn on Detailed Logs: in Arena open Options → Account and tick Detailed Logs (Plugin Support), then restart Arena and play a game. Without it Player.log has no game data.'],
  [/where|find|path|folder|player\.?log/i, 'Player.log is in %USERPROFILE%\\AppData\\LocalLow\\Wizards Of The Coast\\MTGA on Windows and ~/Library/Logs/Wizards Of The Coast/MTGA on macOS. In Settings → Arena log, connect that folder (Chrome or Edge) or upload the file.'],
  [/sync|auto|not updat|missing game/i, 'Sync reads the log in your browser. With auto-sync on, a game arrives when its match ends, and the log is checked every 30 minutes while the page is open (only read when it changed). If a game is missing, it may still be in progress, or it was in Player-prev.log: upload that too.'],
  [/refund|charge|cancel|subscription|billing|pay/i, 'Plans are managed under Plans: you can cancel any time and keep access until the period ends. For a refund, email support with the receipt and we’ll sort it out.'],
  [/delete|privacy|data/i, 'Your synced games stay in this browser. Account → Delete account removes the account, the plan and every synced deck and game.'],
  [/overlay|draft/i, 'The draft overlay reads the log while you draft and shows pick ratings. Open Overlay, connect the MTGA folder, then start a draft in Arena.'],
  [/coach|question|quota|limit/i, 'Free accounts get 5 Coach questions a week, AI Coach 20 and All access 50; the trial gives 20 a day for 3 days. They reset at 00:00 UTC.'],
]

export class FakeSupportService implements SupportService {
  readonly limit = 10
  private readonly delayMs: number
  constructor(opts: { delayMs?: number } = {}) {
    this.delayMs = opts.delayMs ?? 600
  }
  async ask(_history: SupportMessage[], question: string) {
    await new Promise((r) => setTimeout(r, this.delayMs))
    if (safetyCheck(question) === 'refused') return { reply: 'I can’t help with that. Ask me about Arena Coach and I’m glad to help.', refused: true }
    const hit = ANSWERS.find(([re]) => re.test(question))
    return { reply: hit ? hit[1] : 'I’m not sure about that one. Try asking about syncing, Detailed Logs, plans or your data, or email support from Settings.', refused: false }
  }
}

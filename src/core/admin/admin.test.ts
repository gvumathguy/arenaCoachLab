import { describe, expect, it } from 'vitest'
import { aggregateSummaries, overlayTotals, summaryFormats, weekOf } from './allPlayers'
import { crashFingerprint, customRange, effectiveIssue, exportCsv, exportFileName, exportJson, groupCrashes, presetRange, rangeContains, rangeLabel, redactSecrets, sha1Hex, withState } from './health'
import { adminDocMatches, adminEmailKey, adminNamesMatch, onlineFromStatus, sortedAccounts, statCounts, statN, statSeries, userBrief, type ErrorReport } from './model'
import { STANDARD_THRESHOLD, admits, clearedAt, rankTroubleMakers, reasons, thresholdLabel } from './trouble'
import { ticketFromDoc } from '../tickets'

const NOW = Date.parse('2026-12-03T12:00:00Z')
const H = 3_600_000
const report = (id: string, message: string, hoursAgo: number, appVersion = '1.0', uid = 'u1', stack = ''): ErrorReport => ({ id, uid, message, stack, source: 'zone', platform: 'web', appVersion, section: 'decks', createdAt: new Date(NOW - hoursAgo * H).toISOString() })

describe('admin model', () => {
  it('reads adminStats docs defensively', () => {
    const d = { week: { visitors: 3 }, bad: 'x', byCategory: { a: 1, b: 5, c: 'no' }, series: [{ day: '2026-12-01', n: 4, views: 9 }, { n: 1 }] }
    expect(statN(d, 'week.visitors')).toBe(3)
    expect(statN(d, 'bad.visitors')).toBeUndefined()
    expect(statCounts(d, 'byCategory')).toEqual([['b', 5], ['a', 1]])
    expect(statSeries(d, 'views')).toEqual([{ day: '2026-12-01', n: 4, extra: 9 }])
  })

  it('matches admins as live: Names list or one string, any case; admins/{uid} email; RTDB keys', () => {
    expect(adminNamesMatch(['Boss@Example.com '], 'boss@example.com')).toBe(true)
    expect(adminNamesMatch('boss@example.com', 'BOSS@example.com')).toBe(true)
    expect(adminNamesMatch(['x@example.com'], 'boss@example.com')).toBe(false)
    expect(adminNamesMatch(['x@example.com'], undefined)).toBe(false)
    expect(adminDocMatches({ email: 'Boss@example.com' }, 'boss@example.com')).toBe(true)
    expect(adminDocMatches({}, 'boss@example.com')).toBe(false)
    expect(adminEmailKey('First.Last@gmail.com')).toBe('first,last@gmail,com')
  })

  it('names an account from its profile, the display name standing in for the email', () => {
    expect(userBrief('u', { displayName: 'p@example.com', arenaPlayerName: 'Pat#1' })).toEqual({ uid: 'u', arena: 'Pat#1', display: 'p@example.com', email: 'p@example.com' })
  })

  it('turns the status node into one row per person: stale tabs out, newest tab wins, same email merged', () => {
    const now = NOW
    const status = {
      a: { t1: { at: now - 10_000, since: now - 600_000, email: 'a@x.com', section: 'decks' }, t2: { at: now - 1_000, since: now - 60_000, email: 'a@x.com', section: 'coach' } },
      b: { t1: { at: now - 10 * 60_000, since: now - 600_000, email: 'b@x.com' } },
      c: { t1: { at: now - 5_000, email: 'A@x.com', tag: 'Dup#1' } },
    }
    const rows = onlineFromStatus(status, now)
    expect(rows.map((r) => r.uid)).toEqual(['a'])
    expect(rows[0]).toMatchObject({ section: 'coach', tabs: 2, since: now - 600_000 })
  })

  it('sorts and searches the Registered list', () => {
    const rows = [
      { uid: '1', email: 'b@x.com', name: 'Bee', created: '2026-01-01T00:00:00Z', lastSignIn: '2026-12-01T00:00:00Z', providers: [], disabled: false },
      { uid: '2', email: 'a@x.com', name: 'Ann', created: '2026-06-01T00:00:00Z', lastSignIn: '2026-11-01T00:00:00Z', providers: [], disabled: false },
    ]
    expect(sortedAccounts(rows, '', 'lastSignIn').map((r) => r.uid)).toEqual(['1', '2'])
    expect(sortedAccounts(rows, '', 'newest').map((r) => r.uid)).toEqual(['2', '1'])
    expect(sortedAccounts(rows, '', 'email').map((r) => r.uid)).toEqual(['2', '1'])
    expect(sortedAccounts(rows, 'ann', 'oldest').map((r) => r.uid)).toEqual(['2'])
  })
})

describe('health', () => {
  it('SHA-1 matches the standard vectors (live fingerprints are SHA-1)', () => {
    expect(sha1Hex('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d')
    expect(sha1Hex('')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709')
    expect(sha1Hex('a'.repeat(1000))).toBe('291e9a6c66994949b57ba5e650361e98fc36b1ba')
  })

  it('groups the same crash across builds and line numbers, 16 hex digits', () => {
    const a = crashFingerprint('TypeError at https://x.io/a.js?v=12:3:4 id 99', 'minified')
    const b = crashFingerprint('TypeError at https://x.io/b.js?v=77:9:1 id 12', 'other')
    expect(a).toMatch(/^[0-9a-f]{16}$/)
    expect(a).toBe(b)
    const groups = groupCrashes([report('1', 'Boom 1', 1), report('2', 'Boom 2', 2, '1.1', 'u2'), report('3', 'Other', 3)])
    expect(groups[0]).toMatchObject({ count: 2, users: 2, builds: ['1.0', '1.1'] })
  })

  it('a closed issue seen again on a new build shows as Regressed; closing records the newest build', () => {
    const [issue] = groupCrashes([report('1', 'Boom', 1, '1.2'), report('2', 'Boom', 30, '1.1')])
    const closed = withState(issue, undefined, 'closed', NOW - 10 * H)
    expect(closed).toMatchObject({ state: 'closed', closedBuild: '1.2', regressed: false })
    expect(effectiveIssue(issue, closed)).toMatchObject({ state: 'open', regressed: true })
    const [same] = groupCrashes([report('1', 'Boom', 1, '1.1'), report('2', 'Boom', 30, '1.1')])
    expect(effectiveIssue(same, closed).state).toBe('closed')
  })

  it('ranges: presets, custom whole UTC days, labels', () => {
    const r = presetRange('last24h', NOW)
    expect(rangeContains(r, new Date(NOW - 23 * H).toISOString())).toBe(true)
    expect(rangeContains(r, new Date(NOW - 25 * H).toISOString())).toBe(false)
    const c = customRange(Date.parse('2026-12-03T05:00:00Z'), Date.parse('2026-12-01T22:00:00Z'))
    expect(rangeLabel(c)).toBe('2026-12-01 – 2026-12-03 (UTC)')
    expect(rangeContains(c, '2026-12-03T23:59:59Z')).toBe(true)
    expect(rangeContains(c, '2026-12-04T00:00:00Z')).toBe(false)
    expect(rangeLabel(presetRange('allTime', NOW))).toBe('All time')
  })

  it('redacts secrets and emails; the CSV disarms formulas; JSON carries the range', () => {
    // A whole auth header line goes, as live.
    expect(redactSecrets('Authorization: Bearer abcdefghijkl\nkey AIza' + 'x'.repeat(35) + ' mail me@x.com token=abc123')).toBe('Authorization: [REDACTED]\nkey [REDACTED] mail [email] token=[REDACTED]')
    const x = { range: presetRange('last7d', NOW), exportedAt: NOW, crashes: [report('1', '=HYPERLINK("x")', 1)], flagged: [{ uid: 'u9', category: 'abusive', source: 'coach', flags: 2, at: new Date(NOW).toISOString() }], truncated: false }
    const csv = exportCsv(x)
    expect(csv.split('\r\n')[0]).toMatch(/^kind,id,timestamp_utc,uid/)
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain('abuse_flag,u9')
    expect(JSON.parse(exportJson(x))).toMatchObject({ range: { preset: 'last7d' }, counts: { crashReports: 1, flaggedAccounts: 1 }, crashIssues: [{ reports: 1 }] })
    expect(exportFileName(x, 'csv')).toBe('health-export_last7d_20261203T1200Z.csv')
  })
})

describe('trouble makers', () => {
  it('lists tickets, flags and access attempts in the range, worst first, under live’s default threshold', () => {
    const range = presetRange('last7d', NOW)
    const tickets = Array.from({ length: 6 }, (_, i) => ticketFromDoc(`a_2026-12-0${i % 3 + 1}_${i}`, { uid: 'a', status: i ? 'closed' : 'open', createdAt: new Date(NOW - (i + 1) * H).toISOString(), email: i === 2 ? 'a@x.com' : undefined }))
    const old = ticketFromDoc('z_1', { uid: 'z', createdAt: new Date(NOW - 30 * 24 * H).toISOString() })
    const rows = rankTroubleMakers(range, [...tickets, old], [{ uid: 'b', category: 'injection', source: 'support', flags: 2, at: new Date(NOW - H).toISOString() }], [{ uid: 'c', count: 1, lastAt: new Date(NOW - H).toISOString(), what: 'listUsers' }], { b: { uid: 'b', arena: 'Bob#1', display: '', email: 'b@x.com' } })
    expect(rows.map((r) => r.uid)).toEqual(['c', 'a', 'b'])
    expect(rows[1]).toMatchObject({ tickets: 6, ticketsOpen: 1, email: 'a@x.com' })
    expect(rows[2]).toMatchObject({ tag: 'Bob#1', flags: 2 })
    expect(rows.every((r) => admits(STANDARD_THRESHOLD, r))).toBe(true)
    expect(reasons(STANDARD_THRESHOLD, rows[1])).toEqual(['6 tickets'])
    expect(admits({ minTickets: 7, anyFlag: false }, rows[2])).toBe(false)
    expect(thresholdLabel(STANDARD_THRESHOLD)).toBe('6+ tickets, 2+ flags or an access attempt')
    expect(clearedAt(rows[1], NOW + 8 * 24 * H)).toBe(true)
  })
})

describe('all players', () => {
  it('adds every summary up for a period, a format and Bo1/Bo3', () => {
    const s = (day: string, bucket: string, counts: string, boards?: object) => ({ v: 1, d: { [day]: { [bucket]: counts } }, mo: { '2025-01': { [bucket]: counts } }, t: boards ? { all: boards, '30d': boards } : {} })
    const docs = [
      s('2026-12-02', 'Standard|Bo1', '2,1,2,1,1,1,1,0,0,2,1200', { 'Standard|Bo1': { k: { Burn: [10, 6] }, cd: { Shock: [40, 25] } } }),
      s('2026-12-01', 'Explorer|Bo3', '1,1,3,2,2,1,1,1,1,3,1800'),
      { v: 1, d: {}, mo: {} },
    ]
    const all = aggregateSummaries(docs, { period: 'allTime', bestOf: 'all' }, NOW)
    expect(all).toMatchObject({ summaries: 3, players: 2, bo1Matches: 4, bo3Matches: 2 })
    expect(all.totals.games).toBe(10)
    expect(all.formats.map((f) => f.format)).toEqual(['Standard', 'Pioneer'])
    expect(all.decks).toEqual([{ name: 'Other', games: 10, wins: 6, players: 1 }])
    expect(all.cards[0]).toMatchObject({ name: 'Shock', games: 40 })
    const week = aggregateSummaries(docs, { period: 'week', bestOf: 'Bo3' }, NOW)
    expect(week).toMatchObject({ players: 1, bo1Matches: 0, bo3Matches: 1 })
    expect(summaryFormats(docs)).toEqual(['Pioneer', 'Standard'])
    expect(weekOf('2026-12-03')).toBe('2026-11-30')
  })

  it('counts overlay players, sessions and drafts since a time', () => {
    const docs: [string, Record<string, unknown>][] = [['a', { event: 'QD', opens: 2, completedAt: '2026-12-01T00:00:00Z' }], ['a', { event: 'QD', opens: 1, completedAt: '2026-10-01T00:00:00Z' }], ['b', { opens: 9 }]]
    expect(overlayTotals(docs)).toEqual({ users: 1, sessions: 3, drafts: 2 })
    expect(overlayTotals(docs, Date.parse('2026-11-01T00:00:00Z'))).toEqual({ users: 1, sessions: 2, drafts: 1 })
  })
})

import { EVENT_LABELS, PRODUCT_LABELS, SECTION_LABELS, pickCount, statCounts, statN, statSeries, type AdminData } from '../../core/admin/model'
import { overlayTotals } from '../../core/admin/allPlayers'
import { Card, Kpis, PipelinePending, RankedList, SeriesBars, Sub, fmtCompact, fmtCount, fmtUsd, useAdminCtx, useLoad } from './parts'

export type AdminPeriod = 'week' | 'month' | 'allTime'
export const ADMIN_PERIODS: { id: AdminPeriod; label: string }[] = [{ id: 'week', label: 'Last 7 days' }, { id: 'month', label: 'Last 30 days' }, { id: 'allTime', label: 'All time' }]
const periodLabel = (p: AdminPeriod) => ADMIN_PERIODS.find((x) => x.id === p)!.label

/** Admin › Games (live _GamesCard). */
export function GamesCard({ data }: { data: AdminData }) {
  const s = data.stats.games
  const v = (live: string, stat: string) => pickCount(data, live, 'games', stat)
  return (
    <Card id="admin-games" title="Games" sub="Matches completed and tracked (counted when synced)" tone="brass">
      <Kpis items={[
        { label: 'Last hour', value: fmtCount(v('gamesHour', 'lastHour')), sub: 'matches synced' },
        { label: 'Today', value: fmtCount(v('gamesToday', 'today')), sub: 'matches synced (UTC day)' },
        { label: 'Last 7 days', value: fmtCount(v('gamesWeek', 'week')), sub: 'matches synced' },
        { label: 'Last 30 days', value: fmtCount(v('gamesMonth', 'month')), sub: 'matches synced' },
        { label: 'All time', value: fmtCount(v('gamesAll', 'allTime')), sub: 'matches tracked' },
        { label: 'Syncs today', value: fmtCount(statN(s, 'syncsToday')), sub: s ? 'sync runs (UTC day)' : 'needs the pipeline' },
      ]} />
      <Sub>Matches synced per day (30 days)</Sub>
      {s ? <SeriesBars points={statSeries(s)} what="matches" /> : <PipelinePending what="Daily game trends and syncs per day" />}
    </Card>
  )
}

/** Admin › Overlay usage (live _OverlayCard): players, sessions and drafts this week, this month and all time. */
export function OverlayCard() {
  const { admin, now } = useAdminCtx()
  const docs = useLoad('overlay', () => admin.overlayDrafts())
  const t = now()
  const d = new Date(t)
  const periods: [string, number | undefined][] = [['This week', t - 7 * 86_400_000], ['This month', Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)], ['All time', undefined]]
  return (
    <Card id="admin-overlay" title="Overlay usage" sub="Players, sessions and drafts with the draft overlay">
      {docs.error ? <p className="admin-error">Couldn’t load overlay usage: {docs.error}</p> : (
        <Kpis items={periods.map(([label, from]) => {
          const o = overlayTotals(docs.value ?? [], from)
          return { label, value: docs.value ? `${o.users} player${o.users === 1 ? '' : 's'}` : '—', sub: `${o.sessions} sessions · ${o.drafts} drafts` }
        })} />
      )}
    </Card>
  )
}

/** Admin › Subscriptions and engagement (live _SubscriptionsCard). */
export function SubscriptionsCard({ data, period }: { data: AdminData; period: AdminPeriod }) {
  const s = data.stats.subscriptions, c = data.stats.coach, t = data.stats.traffic
  const l = data.live
  const plans = ['AdFree', 'Overlay', 'Coach', 'Yearly']
  const plan = (live: string, stat: string) => l[`subs${live}`] ?? statN(s, `active.${stat}`)
  const allLive = (prefix: string) => plans.every((k) => l[`${prefix}${k}`] != null)
  const sum = (prefix: string) => plans.reduce((a, k) => a + l[`${prefix}${k}`], 0)
  const total = allLive('subs') ? sum('subs') : statN(s, 'activeTotal')
  const canceling = allLive('cancel') ? sum('cancel') : statN(s, 'canceling')
  const started30 = statN(s, 'trials.started30d')
  return (
    <Card id="admin-subscriptions" title="Subscriptions and engagement" sub="Plans, trials, exports, Coach use and where people click">
      <Kpis items={[
        { label: 'Active now', value: fmtCount(total), sub: 'subscriptions (production and testers)' },
        { label: 'Ad-free', value: fmtCount(plan('AdFree', 'adFree')), sub: 'monthly, active' },
        { label: 'Limited Overlay', value: fmtCount(plan('Overlay', 'limitedOverlay')), sub: 'monthly, active' },
        { label: 'AI Coach', value: fmtCount(plan('Coach', 'coach')), sub: 'monthly, active' },
        { label: 'Yearly', value: fmtCount(plan('Yearly', 'yearly')), sub: 'All access, active' },
        { label: 'Data exports sold', value: fmtCount(statN(s, 'exports.sold30d')), sub: s ? `30 days · ${fmtCount(statN(s, 'exports.allTime'))} all time` : 'needs the pipeline' },
        { label: 'Trials started', value: fmtCount(l.trialsStarted ?? statN(s, 'trials.started')), sub: started30 == null ? 'all time' : `all time · ${fmtCount(started30)} in 30 days` },
        { label: 'Trials active', value: fmtCount(l.trialsActive ?? statN(s, 'trials.active')), sub: 'on the 3-day trial now' },
        { label: 'Won’t renew', value: fmtCount(canceling), sub: 'canceled, still active' },
        { label: 'Ever subscribed', value: fmtCount(statN(s, 'everSubscribed')), sub: s ? 'accounts, production' : 'needs the pipeline' },
      ]} />
      <Sub>Last 30 days and all time</Sub>
      {!s && <PipelinePending what="New purchases, cancellations, exports and all-time totals" />}
      <Kpis items={[
        { label: 'New (30 days)', value: fmtCount(statN(s, 'purchases30d')), sub: 'purchases' },
        { label: 'Renewals (30 days)', value: fmtCount(statN(s, 'renewals30d')), sub: 'renewed' },
        { label: 'Canceled (30 days)', value: fmtCount(statN(s, 'canceled30d')), sub: 'cancellations' },
        { label: 'Expired (30 days)', value: fmtCount(statN(s, 'expired30d')), sub: 'ended' },
        { label: 'Purchases, all time', value: fmtCount(statN(s, 'allTime.purchases')), sub: 'since webhook logging' },
        { label: 'Cancellations, all time', value: fmtCount(statN(s, 'allTime.cancellations')), sub: 'since webhook logging' },
      ]} />
      {s && (
        <>
          <Sub>Purchases by product (30 days)</Sub>
          <RankedList entries={statCounts(s, 'byProduct30d')} what="purchases" labels={PRODUCT_LABELS} />
          <Sub>Purchases per day (30 days)</Sub>
          <SeriesBars points={statSeries(s, 'canceled')} what="purchases" extraWhat="cancellations" />
          <Sub>Free Users (complimentary access)</Sub>
          <Kpis items={[
            { label: 'Test purchases (30 days)', value: fmtCount(statN(s, 'sandbox.purchases30d')), sub: `${fmtCount(statN(s, 'sandbox.allTime.purchases'))} all time` },
            { label: 'Test exports (30 days)', value: fmtCount(statN(s, 'sandbox.exports30d')), sub: `${fmtCount(statN(s, 'sandbox.allTime.exports'))} all time` },
            { label: 'Test cancellations (30 days)', value: fmtCount(statN(s, 'sandbox.canceled30d')), sub: 'sandbox' },
            { label: 'Testers subscribed', value: fmtCount(statN(s, 'sandbox.everSubscribed')), sub: 'accounts, ever' },
          ]} />
        </>
      )}
      <Sub>AI Coach</Sub>
      {!c ? <PipelinePending what="Coach questions, blocked prompts and token use" /> : (
        <>
          <Kpis items={[
            { label: 'Answers today', value: fmtCount(statN(c, 'today.answers')), sub: `${fmtCount(statN(c, 'today.blocked'))} blocked` },
            { label: 'Answers (7 days)', value: fmtCount(statN(c, 'week.answers')), sub: `${fmtCount(statN(c, 'week.blocked'))} blocked` },
            { label: 'Answers (30 days)', value: fmtCount(statN(c, 'month.answers')), sub: `${fmtCount(statN(c, 'month.blocked'))} blocked` },
            { label: 'Answers, all time', value: fmtCount(statN(c, 'allTime.answers')), sub: `${fmtCount(statN(c, 'allTime.blocked'))} blocked` },
            { label: 'Tokens (30 days)', value: fmtCompact(statN(c, 'month.tokens')), sub: 'input + output' },
            { label: 'Model cost (30 days)', value: fmtUsd(statN(c, 'month.costUsd')), sub: `${fmtUsd(statN(c, 'allTime.costUsd'))} all time` },
          ]} />
          <Sub>Coach answers per day (30 days)</Sub>
          <SeriesBars points={statSeries(c, 'blocked')} what="answers" extraWhat="blocked" />
        </>
      )}
      <Sub>Clicks by section ({periodLabel(period).toLowerCase()})</Sub>
      {!t ? <PipelinePending what="Clicks by section and key actions" /> : (
        <>
          <RankedList entries={statCounts(t, `clickAreas.${period}`)} what="clicks" labels={SECTION_LABELS} />
          <Sub>Key actions</Sub>
          <RankedList entries={statCounts(t, `eventNames.${period}`)} what="times" labels={EVENT_LABELS} />
        </>
      )}
    </Card>
  )
}

/** Admin › Website (live _WebsiteCard). */
export function WebsiteCard({ data, period }: { data: AdminData; period: AdminPeriod }) {
  const t = data.stats.traffic
  const l = data.live
  const visitors = { week: l.visitorsWeek, month: l.visitorsMonth, allTime: l.everSeen }[period]
  const days = { week: l.visitorDaysWeek, month: l.visitorDaysMonth, allTime: l.visitorDaysAll }[period]
  return (
    <Card id="admin-website" title="Website" sub={`Usage and traffic: ${periodLabel(period).toLowerCase()}`} tone="brass">
      <Kpis items={[
        { label: 'Visitors', value: fmtCount(visitors ?? statN(t, `${period}.visitors`)), sub: 'distinct accounts' },
        { label: 'Visitor-days', value: fmtCount(days ?? statN(t, `${period}.visitorDays`)), sub: 'accounts × days active' },
        { label: 'Sessions', value: fmtCount(statN(t, `${period}.sessions`)), sub: 'app opens' },
        { label: 'Section views', value: fmtCount(statN(t, `${period}.views`)), sub: 'page views' },
        { label: 'Clicks', value: fmtCount(statN(t, `${period}.clicks`)), sub: 'on cards and rows' },
      ]} />
      {!t ? <PipelinePending what="Sessions, page views, clicks, platforms and daily trends" /> : (
        <>
          <Sub>Most viewed sections</Sub>
          <RankedList entries={statCounts(t, `sections.${period}`)} what="views" labels={SECTION_LABELS} />
          <Sub>Platforms</Sub>
          <RankedList entries={statCounts(t, `platforms.${period}`)} what="visitor-days" />
          <Sub>Visitors per day (30 days)</Sub>
          <SeriesBars points={statSeries(t, 'views')} what="visitors" extraWhat="views" />
        </>
      )}
    </Card>
  )
}

/**
 * Admin › Ladders on Discord: what live's ladder functions would post (functions/src/ladderResults.ts
 * `discordMessage` and `newLadderMessage`), as a preview. The Lab never posts (owner's decision pending).
 */
import type { Ladder } from '../models'

export interface DiscordPreview { content: string; title: string; lines: string[] }
const url = (l: Ladder) => `https://arenacoach.io/l/${l.id}`
const rating = (l: Ladder, r: number) => (l.scoring === 'elo' ? `${Math.round(r)}` : `${Number.isInteger(r) ? r : r.toFixed(1)} pts`)
export const ladderOver = (l: Ladder, now: number) => l.status === 'ended' || Date.parse(l.endsAt) <= now

/** The results post: the champion, then the top 10 (live shows a recap written by a model; the preview leaves it out). */
export function resultsPreview(l: Ladder): DiscordPreview {
  const top = [...l.players].sort((a, b) => b.rating - a.rating).slice(0, 10)
  const rest = l.players.length - top.length
  const champ = top[0]
  return {
    content: champ ? `**${l.name}** is over. Congratulations to **${champ.name}**!` : `**${l.name}** is over.`,
    title: `${l.name}: final results`.slice(0, 256),
    lines: [...top.map((r, i) => `**${i + 1}.** ${r.name}: ${rating(l, r.rating)} (${r.wins}-${r.losses})`), ...(rest > 0 ? [`…and ${rest} more`] : []),
      `Format: ${l.format} · Best of ${l.bestOf}`, `Matches: ${l.matches.filter((m) => m.status === 'confirmed').length}`, `Arena Coach ladders · arenacoach.io${l.ownerName ? ` · Run by ${l.ownerName}` : ''}`],
  }
}
/** The new-ladder post to the ladders channel. */
export function newLadderPreview(l: Ladder): DiscordPreview {
  const by = l.ownerName ? ` by ${l.ownerName}` : ''
  return {
    content: `New ladder: **${l.name}**${by}. Join here: ${url(l)}`,
    title: l.name,
    lines: [`Format: ${l.format} · Best of ${l.bestOf}`, `Players: ${l.maxPlayers > 0 ? `Up to ${l.maxPlayers}` : 'Open'}`, `${l.startsAt.slice(0, 10)} to ${l.endsAt.slice(0, 10)}`, ...(l.description ? [l.description.slice(0, 300)] : [])],
  }
}

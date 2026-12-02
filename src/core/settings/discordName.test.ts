import { describe, expect, it } from 'vitest'
import { cleanDiscordName } from './discordName'

describe('cleanDiscordName', () => {
  it('accepts Discord usernames, old tags included', () => {
    expect(cleanDiscordName('arena.player')).toBe('arena.player')
    expect(cleanDiscordName('arena_player')).toBe('arena_player')
    expect(cleanDiscordName('Arena#1234')).toBe('Arena#1234')
  })

  it('trims and drops a leading @', () => {
    expect(cleanDiscordName('  @arena.player ')).toBe('arena.player')
    expect(cleanDiscordName('@ ab')).toBe('ab')
  })

  it('rejects anything that is not a username', () => {
    for (const bad of ['', ' ', 'a', 'has space', '<b>x</b>', 'name#12', 'x'.repeat(33), 'https://discord.gg/abc', 'emoji😀', 'zero​width', 'line\nbreak', null, undefined, 42]) {
      expect(cleanDiscordName(bad), String(bad)).toBeNull()
    }
  })
})

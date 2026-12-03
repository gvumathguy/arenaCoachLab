import { describe, expect, it } from 'vitest'
import { LAB_PRINT_PREFIX, logFingerprint, rawLogKey } from './fingerprint'

describe('log fingerprints (users/{uid}.logFingerprints)', () => {
  it('keys a log as the live app does: its name and a hash of its first 4 KB', () => {
    // Live: `${name with [^A-Za-z0-9._-] → _}_${FNV-1a of the first 4096 code units, hex}`.
    expect(rawLogKey('Player.log', 'abc')).toBe('Player.log_1a47e90b')
    expect(rawLogKey('Player-prev (1).log', 'abc')).toBe('Player-prev__1_.log_1a47e90b')
    expect(rawLogKey('Player.log', 'x'.repeat(4096))).toBe(rawLogKey('Player.log', 'x'.repeat(4096) + 'more'))
  })

  it('prints a log by its length and a SHA-256 of its last 1 MB, marked as the Lab’s so the old app never takes it for its own', async () => {
    expect(await logFingerprint('abc')).toBe(`${LAB_PRINT_PREFIX}:3:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`)
    expect(LAB_PRINT_PREFIX.startsWith('p')).toBe(false)
    const big = 'a'.repeat(2 << 20)
    expect(await logFingerprint(big)).not.toBe(await logFingerprint(big + 'b'))
  })
})

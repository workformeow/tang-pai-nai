import { describe, expect, it } from 'vitest'
import { liveDataOf, liveEventOf, sharingPokes } from './live.channel'

describe('sharingPokes', () => {
  it("one message per user's own channel, duplicates once", () => {
    expect(sharingPokes(['alice', 'bob', 'alice'])).toEqual([
      { channel: 'user:alice', sharing: true },
      { channel: 'user:bob', sharing: true },
    ])
  })
})

describe('liveEventOf / liveDataOf', () => {
  it('sends a row poke as `poke` with its seq and device', () => {
    const message = { channel: 'book:pa' as const, poke: { seq: 3, deviceId: 'phone' } }
    expect(liveEventOf(message)).toBe('poke')
    expect(liveDataOf(message)).toEqual({ seq: 3, deviceId: 'phone' })
  })

  it('sends a sharing change as `sharing` with nothing in it (sharing rule 17)', () => {
    const message = { channel: 'user:alice' as const, sharing: true as const }
    expect(liveEventOf(message)).toBe('sharing')
    expect(liveDataOf(message)).toEqual({})
  })
})

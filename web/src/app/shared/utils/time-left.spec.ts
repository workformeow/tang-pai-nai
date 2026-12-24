import { timeLeft } from './time-left'

const HOUR_MS = 60 * 60_000

describe('timeLeft', () => {
  it.each([
    [7 * 24 * HOUR_MS, '7 วัน'],
    [24 * HOUR_MS, '1 วัน'],
    [23 * HOUR_MS, '23 ชั่วโมง'],
    [HOUR_MS - 1, null],
    [-1, null],
  ])('%i ms is %s', (ms, words) => {
    expect(timeLeft(ms, 'th-TH')).toBe(words)
  })
})

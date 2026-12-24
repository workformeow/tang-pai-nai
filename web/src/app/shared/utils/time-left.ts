const HOUR_MS = 60 * 60_000
const DAY_MS = 24 * HOUR_MS

/**
 * How long something still lasts: whole days, or hours on its last day; null under an hour.
 * e.g. `timeLeft(604800000, 'th-TH')` → `'7 วัน'`, `timeLeft(60000, 'th-TH')` → `null`
 */
export const timeLeft = (ms: number, locale: string): string | null => {
  if (ms < HOUR_MS) {
    return null
  }
  const [unit, size] = ms < DAY_MS ? (['hour', HOUR_MS] as const) : (['day', DAY_MS] as const)
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(
    Math.round(ms / size)
  )
}

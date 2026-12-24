import { FUTURE, periodName } from '@/core/transaction'
import type { SharedPeriod } from './report-link.type'

/** A period by name; "อนาคต" and "ทั้งหมด" by their chip's word. */
export const sharedPeriodName = (
  { unit, from, to }: SharedPeriod,
  locale: string,
  t: (key: string) => string
): string =>
  unit === FUTURE || unit === 'all'
    ? t(unit === 'all' ? 'transactions.period.all' : 'transactions.period.future')
    : periodName(unit, { from, to }, locale)

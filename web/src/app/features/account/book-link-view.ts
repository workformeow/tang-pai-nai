import type { BookLinkView } from '@/core/book-link'
import type { DayRange } from '@/core/transaction'
import { addMonths } from '@/shared/utils'

/** The ready-made ranges of "ช่วงที่ให้ดู", then the one with dates of its own. */
export const RANGE_CHOICES = ['all', 'month', 'three', 'year', 'custom'] as const
export type RangeChoice = (typeof RANGE_CHOICES)[number]

/** `from` and `to` are those of "กำหนดเอง", kept while another is chosen; `to` '' = no end. */
export interface LinkRange {
  choice: RangeChoice
  from: string
  to: string
}

/**
 * The days a choice means today. They stay put once the link is saved: "3 เดือนล่าสุด" doesn't
 * move on with the months.
 * e.g. today `'2026-12-24'`: `three` → `{ from: '2026-10-01', to: null }`
 */
export const daysOf = ({ choice, from, to }: LinkRange, today: string): DayRange => {
  const month = `${today.slice(0, 7)}-01`
  switch (choice) {
    case 'all':
      return { from: null, to: null }
    case 'month':
      return { from: month, to: null }
    case 'three':
      return { from: addMonths(month, -2), to: null }
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: null }
    case 'custom':
      return { from: from || null, to: to || null }
  }
}

export const isBackwards = ({ choice, from, to }: LinkRange): boolean =>
  choice === 'custom' && to !== '' && from > to

/** A saved link's days as a choice: a ready-made one when today it still means those days. */
export const rangeOf = (
  link: Pick<BookLinkView, 'showFrom' | 'showTo'> | null,
  today: string
): LinkRange => {
  const from = link?.showFrom ?? `${today.slice(0, 7)}-01`
  const to = link?.showTo ?? ''
  const same = RANGE_CHOICES.find((choice) => {
    const days = daysOf({ choice, from: '', to: '' }, today)
    return (
      choice !== 'custom' &&
      days.from === (link?.showFrom ?? null) &&
      days.to === (link?.showTo ?? null)
    )
  })
  return { choice: same ?? 'custom', from, to }
}

/** The text key for what a book link shows ("รวมธุรกรรมและโน้ต"). */
export const viewKey = ({
  showTransactions,
  showNotes,
}: Pick<BookLinkView, 'showTransactions' | 'showNotes'>): string => {
  if (!showTransactions) {
    return 'bookLinks.totalsOnly'
  }
  return showNotes ? 'bookLinks.withNotes' : 'bookLinks.withoutNotes'
}

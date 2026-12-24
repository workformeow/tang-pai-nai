import type { SharedTransaction } from '@/core/report-link'
import type { DayGroup, ShareRow } from './report-rows'

/** The most transactions one picture lists (owner's choice Q4); it says how many are left. */
export const IMAGE_ROWS = 50
/** The picture's width in CSS px, a phone's: the text reads the same size in a chat. */
export const IMAGE_WIDTH = 375

/** What a shared category report says, every text ready to draw. */
export interface ReportImage {
  name: string
  icon: string
  color: string
  /** "ไม่รวมหมวดหมู่ย่อย" on the parent's own money. */
  tag: string | null
  period: string
  currencyCode: string
  amount: string
  tone: 'income' | 'expense' | 'plain'
  shares: { heading: string; rows: ShareRow[] } | null
  /** Null unless the person turned on "แสดงธุรกรรม". */
  transactions: { heading: string; days: DayGroup<SharedTransaction>[]; more: string | null } | null
  asOf: string
}

/** Safari draws nothing past these: canvas pixels in all, and along one side. */
const MAX_PIXELS = 16_000_000
const MAX_SIDE = 16_000

/**
 * Canvas pixels per CSS pixel: 3 for a sharp picture, less for a long one a phone couldn't draw.
 * e.g. `imageScale(600)` → `3`, `imageScale(8000)` → `2`
 */
export const imageScale = (height: number): number =>
  Math.min(3, MAX_SIDE / height, Math.sqrt(MAX_PIXELS / (IMAGE_WIDTH * height)))

const segments = (text: string, granularity: 'grapheme' | 'word'): string[] =>
  [...new Intl.Segmenter('th', { granularity }).segment(text)].map((part) => part.segment)

/**
 * The text cut with "…" to fit a width, never inside a Thai letter and its marks.
 * e.g. (each letter 1 wide) `fitText('coffee', 4, measure)` → `'cof…'`,
 * `fitText('tea', 4, measure)` → `'tea'`
 */
export const fitText = (text: string, width: number, measure: (text: string) => number): string => {
  if (measure(text) <= width) {
    return text
  }
  const letters = segments(text, 'grapheme')
  while (letters.length > 0 && measure(`${letters.join('').trimEnd()}…`) > width) {
    letters.pop()
  }
  return `${letters.join('').trimEnd()}…`
}

/**
 * The text on at most `lines` lines, broken between words (Thai has no spaces); the last is cut.
 * e.g. (each letter 1 wide) `wrapText('iced coffee', 7, 2, measure)` → `['iced', 'coffee']`
 */
export const wrapText = (
  text: string,
  width: number,
  lines: number,
  measure: (text: string) => number
): string[] => {
  const words = segments(text, 'word')
  const result: string[] = []
  while (words.length > 0 && result.length < lines - 1) {
    let line = words.shift() ?? ''
    while (words.length > 0 && measure((line + words[0]).trimEnd()) <= width) {
      line += words.shift() ?? ''
    }
    result.push(fitText(line.trim(), width, measure))
  }
  const rest = words.join('').trim()
  return rest ? [...result, fitText(rest, width, measure)] : result
}

/** ASCII only, as the export's. e.g. `imageFileName('2026-12-24')` → `'tangpainai-report-2026-12-24.png'` */
export const imageFileName = (day: string): string => `tangpainai-report-${day}.png`

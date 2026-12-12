/** One character of a rolling number. */
export interface RollCell {
  /** Place counted from the right, so units stay units when the number grows. */
  slot: number
  char: string
  /** The character it rolls away from; null when it doesn't roll. */
  prev: string | null
  rolling: boolean
  /** Bumped on each change, so the cell's element is made again and its animation replays. */
  gen: number
  /** The stagger before it rolls, in ms (left to right over the changed cells). */
  delay: number
  key: string
}

/** The gap between two changed cells rolling. */
const STAGGER_MS = 30
/** No more than this many steps of stagger, so a long number still settles quickly. */
const MAX_STEPS = 6

/**
 * The cells of `text`, rolling the ones that changed since `last` (none on the first value).
 * e.g. `rollCells('1,250', null).some((c) => c.rolling)` → `false`;
 * `rollCells('1,240', rollCells('1,250', null)).filter((c) => c.rolling).map((c) => [c.prev, c.char])`
 * → `[['5', '4']]`
 */
export function rollCells(text: string, last: readonly RollCell[] | null): RollCell[] {
  const chars = [...text]
  const before = new Map((last ?? []).map((cell) => [cell.slot, cell]))
  let step = 0
  return chars.map((char, index) => {
    const slot = chars.length - 1 - index
    const old = before.get(slot)
    const changed = last !== null && old?.char !== char
    const gen = changed ? (old?.gen ?? 0) + 1 : (old?.gen ?? 0)
    const delay = changed ? Math.min(step++, MAX_STEPS) * STAGGER_MS : 0
    return {
      slot,
      char,
      prev: changed ? (old?.char ?? null) : null,
      rolling: changed,
      gen,
      delay,
      key: `${slot}:${gen}`,
    }
  })
}

import type { Category } from '@/core/category'
import type { RecurringRule, RuleItem, RuleState } from './recurring.type'

/** The parts of a rule's category its row shows. */
export type RuleCategory = Pick<Category, 'type' | 'name' | 'icon' | 'color'>

/** A debt rule's debt as its row shows it. */
export interface RuleDebt {
  person: string
  direction: string
}

/**
 * Where a rule stands: ended (no next date), paused, stopped by an archived wallet, a hidden
 * category or a closed debt (rule 12), or active.
 * e.g. `ruleState({ nextOn: null, isPaused: true }, null)` → `'ended'`,
 * `ruleState({ nextOn: '2026-12-01', isPaused: false }, { kind: 'wallet', name: 'Cash' })` →
 * `'stopped'`
 */
export const ruleState = (
  rule: Pick<RecurringRule, 'nextOn' | 'isPaused'>,
  stoppedBy: RuleItem['stoppedBy']
): RuleState => {
  if (rule.nextOn === null) {
    return 'ended'
  }
  if (rule.isPaused) {
    return 'paused'
  }
  return stoppedBy ? 'stopped' : 'active'
}

/**
 * The first occurrence still due: only an active ask-first rule whose next date has come.
 * e.g. `ruleDueOn({ confirm: true, nextOn: '2026-12-01' }, 'active', '2026-12-11')` →
 * `'2026-12-01'`, `ruleDueOn({ confirm: false, nextOn: '2026-12-01' }, 'active', '2026-12-11')`
 * → `null`
 */
export const ruleDueOn = (
  rule: Pick<RecurringRule, 'confirm' | 'nextOn'>,
  state: RuleState,
  today: string
): string | null =>
  state === 'active' && rule.confirm && rule.nextOn !== null && rule.nextOn <= today
    ? rule.nextOn
    : null

/**
 * What a rule's row shows from its kind: a debt rule its person and a sign by the debt's
 * direction (a lent debt's money comes back, +); a transfer no title, icon or colour (−); a
 * transaction its category's (+ for income).
 * e.g. `ruleLook('debt', null, { person: 'แม่', direction: 'lent' })` →
 * `{ sign: 1, debtDirection: 'lent', title: 'แม่', icon: '', color: '' }`
 */
export const ruleLook = (
  kind: RecurringRule['kind'],
  category: RuleCategory | null,
  debt: RuleDebt | null
): Pick<RuleItem, 'sign' | 'debtDirection' | 'title' | 'icon' | 'color'> => {
  if (kind === 'transfer') {
    return { sign: -1, debtDirection: null, title: '', icon: '', color: '' }
  }
  const look = { icon: category?.icon ?? '', color: category?.color ?? '' }
  if (debt) {
    const lent = debt.direction === 'lent'
    return {
      sign: lent ? 1 : -1,
      debtDirection: lent ? 'lent' : 'borrowed',
      title: debt.person,
      ...look,
    }
  }
  return {
    sign: category?.type === 'income' ? 1 : -1,
    debtDirection: null,
    title: category?.name ?? '',
    ...look,
  }
}

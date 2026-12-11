import { ruleDueOn, ruleLook, ruleState } from './rule-item'
import type { RuleCategory } from './rule-item'

const food: RuleCategory = { type: 'expense', name: 'อาหาร', icon: 'utensils', color: '#f97316' }
const salary: RuleCategory = { type: 'income', name: 'เงินเดือน', icon: 'wallet', color: '#22c55e' }

describe('ruleState', () => {
  const cash = { kind: 'wallet' as const, name: 'Cash' }

  it('reads ended, then paused, then stopped, then active', () => {
    expect(ruleState({ nextOn: null, isPaused: true }, cash)).toBe('ended')
    expect(ruleState({ nextOn: '2026-12-01', isPaused: true }, cash)).toBe('paused')
    expect(ruleState({ nextOn: '2026-12-01', isPaused: false }, cash)).toBe('stopped')
    expect(ruleState({ nextOn: '2026-12-01', isPaused: false }, null)).toBe('active')
  })
})

describe('ruleDueOn', () => {
  const askFirst = { confirm: true, nextOn: '2026-12-01' }

  it('is the next date of an active ask-first rule once it has come', () => {
    expect(ruleDueOn(askFirst, 'active', '2026-12-11')).toBe('2026-12-01')
    expect(ruleDueOn(askFirst, 'active', '2026-12-01')).toBe('2026-12-01')
  })

  it('is null before the date, for a rule that records by itself, or one not active', () => {
    expect(ruleDueOn(askFirst, 'active', '2026-11-30')).toBeNull()
    expect(ruleDueOn({ ...askFirst, confirm: false }, 'active', '2026-12-11')).toBeNull()
    expect(ruleDueOn(askFirst, 'paused', '2026-12-11')).toBeNull()
    expect(ruleDueOn({ confirm: true, nextOn: null }, 'active', '2026-12-11')).toBeNull()
  })
})

describe('ruleLook', () => {
  it('shows a transaction rule by its category, + for income', () => {
    expect(ruleLook('transaction', food, null)).toEqual({
      sign: -1,
      debtDirection: null,
      title: 'อาหาร',
      icon: 'utensils',
      color: '#f97316',
    })
    expect(ruleLook('transaction', salary, null).sign).toBe(1)
    expect(ruleLook('transaction', null, null)).toEqual({
      sign: -1,
      debtDirection: null,
      title: '',
      icon: '',
      color: '',
    })
  })

  it('shows a transfer rule with no title, icon or colour, always −', () => {
    expect(ruleLook('transfer', salary, null)).toEqual({
      sign: -1,
      debtDirection: null,
      title: '',
      icon: '',
      color: '',
    })
  })

  it("shows a debt rule by its person, signed by the debt's direction, with its category's icon", () => {
    expect(ruleLook('debt', null, { person: 'แม่', direction: 'lent' })).toEqual({
      sign: 1,
      debtDirection: 'lent',
      title: 'แม่',
      icon: '',
      color: '',
    })
    expect(ruleLook('debt', food, { person: 'ธนาคาร', direction: 'borrowed' })).toEqual({
      sign: -1,
      debtDirection: 'borrowed',
      title: 'ธนาคาร',
      icon: 'utensils',
      color: '#f97316',
    })
  })

  it('shows a debt rule whose debt is gone like a transaction rule', () => {
    expect(ruleLook('debt', salary, null)).toEqual(ruleLook('transaction', salary, null))
  })
})

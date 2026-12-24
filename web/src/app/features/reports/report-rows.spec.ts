import type { TransactionItem } from '@/core/transaction'
import { dayGroups } from './report-rows'

const item = (id: string, occurredOn: string, amount: number, type = 'expense') =>
  ({ id, occurredOn, amount, type, currencyCode: 'THB' }) as TransactionItem

describe('dayGroups', () => {
  const items = [
    item('a', '2026-12-22', 100),
    item('b', '2026-12-22', 30, 'income'),
    item('c', '2026-12-21', 5),
  ]
  const money = (minor: number) => String(minor)

  it('groups by day, each with its net and signed rows', () => {
    const days = dayGroups(items, 10, 'en-GB', money)
    expect(days.map(({ number, title, total }) => [number, title, total])).toEqual([
      ['22', 'Tuesday', '-70'],
      ['21', 'Monday', '-5'],
    ])
    expect(days[0].rows.map(({ amount, positive }) => [amount, positive])).toEqual([
      ['-100', false],
      ['30', true],
    ])
  })

  it('stops at the limit, the day still counting all of its rows', () => {
    const days = dayGroups(items, 1, 'en-GB', money, () => 'Today')
    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({ title: 'Today', total: '-70' })
    expect(days[0].rows).toHaveLength(1)
  })
})

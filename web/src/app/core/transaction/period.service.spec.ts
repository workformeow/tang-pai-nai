import { TestBed } from '@angular/core/testing'
import { setUpDebts } from '@/core/debt/debt-testing'
import { PeriodService } from './period.service'

describe('PeriodService', () => {
  it('chooses a unit from the period strip; กำหนดเอง asks for its days first', async () => {
    localStorage.clear()
    const { db } = await setUpDebts()
    const period = TestBed.inject(PeriodService)
    period.chooseUnit('year')
    expect(period.unit()).toBe('year')
    expect(period.customSheet()).toBe(false)
    period.chooseUnit('custom')
    expect(period.unit()).toBe('year')
    expect(period.customSheet()).toBe(true)
    db.close()
  })
})

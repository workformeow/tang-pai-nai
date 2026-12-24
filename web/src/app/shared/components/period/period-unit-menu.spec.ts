import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import th from '@/core/i18n/th.json'
import { PeriodUnitMenu } from './period-unit-menu'

describe('PeriodUnitMenu', () => {
  let fixture: ComponentFixture<PeriodUnitMenu>
  let chosen: string[]

  const element = () => fixture.nativeElement as HTMLElement
  const button = () => element().querySelector<HTMLElement>('button[aria-haspopup="menu"]')
  const items = () => [...element().querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
  const item = (text: string) => items().find((el) => el.textContent.trim() === text)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
    })
    fixture = TestBed.createComponent(PeriodUnitMenu)
    fixture.componentRef.setInput('units', Object.keys(th.transactions.unit))
    fixture.componentRef.setInput('unit', 'month')
    chosen = []
    fixture.componentInstance.chosen.subscribe((unit) => chosen.push(unit))
    await settle()
  })

  afterEach(() => fixture.destroy())

  it('names the unit in use, lists them all with it ticked, and hands back the one tapped', async () => {
    expect(button()?.getAttribute('aria-label')).toBe(
      `${th.transactions.viewBy} ${th.transactions.unit.month}`
    )
    button()?.click()
    await settle()
    expect(button()?.getAttribute('aria-expanded')).toBe('true')
    expect(items().map((el) => el.textContent.trim())).toEqual(Object.values(th.transactions.unit))
    expect(item(th.transactions.unit.month)?.getAttribute('aria-checked')).toBe('true')
    item(th.transactions.unit.year)?.click()
    await settle()
    expect(chosen).toEqual(['year'])
    expect(items()).toHaveLength(0)
  })

  it('closes on a tap outside and on Tab, choosing nothing', async () => {
    button()?.click()
    await settle()
    document.body.click()
    await settle()
    expect(items()).toHaveLength(0)
    button()?.click()
    await settle()
    items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    await settle()
    expect(items()).toHaveLength(0)
    expect(chosen).toEqual([])
  })
})

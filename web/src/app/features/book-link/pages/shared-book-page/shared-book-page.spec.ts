import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap } from '@angular/router'
import { BehaviorSubject } from 'rxjs'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { toastState } from '@spartan-ng/brain/sonner'
import { BookLinkService } from '@/core/book-link'
import type { OpenedBook } from '@/core/book-link'
import th from '@/core/i18n/th.json'
import type { DayRange } from '@/core/transaction'
import { SharedBookPage } from './shared-book-page'

const NOW = new Date(2026, 11, 24, 15, 0).getTime()
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' }
const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' }
const ALL_DAYS = { from: null, to: null }

const book = (range: DayRange, note: string, extra: Partial<OpenedBook> = {}): OpenedBook => ({
  book: { name: 'ทริปกองกลาง', icon: 'lucidePlane', color: '#0369a1' },
  currencies: [
    {
      code: 'THB',
      minorUnit: 2,
      opening: 0,
      income: 100_000,
      expense: 40_000,
      categories: [
        {
          name: 'อาหาร',
          icon: 'lucideUtensils',
          color: '#c2410c',
          type: 'expense',
          amount: 40_000,
        },
      ],
    },
  ],
  transactions: {
    count: 1,
    rows: [
      {
        name: 'อาหาร',
        icon: 'lucideUtensils',
        color: '#c2410c',
        type: 'expense',
        currencyCode: 'THB',
        occurredOn: range.from ?? '2026-12-21',
        amount: 40_000,
        note,
      },
    ],
  },
  showNotes: true,
  span: { first: '2026-10-05', last: '2026-12-21' },
  showTo: null,
  range,
  updatedAt: NOW - 60_000,
  expiresAt: NOW + 7 * 24 * 60 * 60_000,
  ...extra,
})

describe('SharedBookPage', () => {
  let fixture: ComponentFixture<SharedBookPage>
  const open = vi.fn<BookLinkService['open']>()
  const element = () => fixture.nativeElement as HTMLElement
  const text = () => element().textContent.replace(/\s+/g, ' ')
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }
  const chips = () => [...element().querySelectorAll<HTMLElement>('app-period-strip [role="tab"]')]
  const chosen = () =>
    chips()
      .find((chip) => chip.getAttribute('aria-selected') === 'true')
      ?.textContent.trim()
  const chip = (label: string) => chips().find((item) => item.textContent.trim() === label)

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    open.mockReset()
    toastState.dismiss()
    window.scrollTo = vi.fn()
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: BookLinkService, useValue: { open } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ token: 'abc' })) },
        },
      ],
    })
    fixture = TestBed.createComponent(SharedBookPage)
  })

  afterEach(() => {
    toastState.dismiss()
    vi.useRealTimers()
  })

  it('opens on this month, with the balance, the rows and no way into the app', async () => {
    open.mockResolvedValue(book(DECEMBER, 'ธันวา'))
    await settle()
    expect(open).toHaveBeenCalledExactlyOnceWith('abc', DECEMBER, true)
    expect(element().querySelector('h1')?.textContent).toBe('ทริปกองกลาง')
    expect(text()).toContain('คงเหลือ · THB 600.00')
    expect(text()).toContain('ธันวา')
    expect(text()).toContain('วันนี้ 14:59')
    expect(text()).toContain('7 วัน')
    expect(chips().map((item) => item.textContent.trim())).toEqual([
      '10/2026',
      th.transactions.period.monthLast,
      th.transactions.period.monthThis,
    ])
    expect(element().querySelectorAll('a')).toHaveLength(0)
  })

  it('turns to another month and says what was left at its end', async () => {
    open.mockResolvedValueOnce(book(DECEMBER, 'ธันวา'))
    await settle()
    open.mockResolvedValueOnce(book(NOVEMBER, 'พฤศจิกา'))
    chip(th.transactions.period.monthLast)?.click()
    await settle()
    expect(open).toHaveBeenLastCalledWith('abc', NOVEMBER)
    expect(text()).toContain('คงเหลือ ณ 30 พ.ย. · THB')
    expect(text()).toContain('พฤศจิกา')
    expect(text()).not.toContain('ธันวา ')
  })

  it('goes back to the month on show when another can’t be read', async () => {
    open.mockResolvedValueOnce(book(DECEMBER, 'ธันวา'))
    await settle()
    open.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }))
    chip(th.transactions.period.monthLast)?.click()
    await settle()
    expect(chosen()).toBe(th.transactions.period.monthThis)
    expect(text()).toContain('ธันวา')
  })

  it('shows the last period asked for, even when an earlier answer comes later', async () => {
    open.mockResolvedValueOnce(book(DECEMBER, 'ธันวา'))
    await settle()
    let answerSlow: (value: OpenedBook) => void = () => undefined
    open.mockReturnValueOnce(new Promise((resolve) => (answerSlow = resolve)))
    chip('10/2026')?.click()
    fixture.detectChanges()
    open.mockResolvedValueOnce(book(NOVEMBER, 'พฤศจิกา'))
    chip(th.transactions.period.monthLast)?.click()
    await settle()
    answerSlow(book({ from: '2026-10-01', to: '2026-10-31' }, 'ตุลา'))
    await settle()
    expect(chosen()).toBe(th.transactions.period.monthLast)
    expect(text()).toContain('พฤศจิกา')
    expect(text()).not.toContain('ตุลา')
  })

  it('opens a link with a last day whole, as of that day', async () => {
    open.mockResolvedValue(
      book(ALL_DAYS, 'ทริป', {
        span: { first: '2026-12-14', last: '2026-12-21' },
        showTo: '2026-12-21',
      })
    )
    await settle()
    expect(chosen()).toBe(th.transactions.period.all)
    expect(text()).toContain('คงเหลือ ณ 21 ธ.ค. · THB')
    // Days after the last one shown aren't offered: "วัน" starts on the 21st, not today.
    fixture.componentInstance.chooseUnit('day')
    await settle()
    expect(open).toHaveBeenLastCalledWith('abc', { from: '2026-12-21', to: '2026-12-21' })
    expect(chips()).toHaveLength(8)
  })

  it('has categories only when the transactions aren’t shown', async () => {
    open.mockResolvedValue(book(DECEMBER, '', { transactions: null }))
    await settle()
    expect(element().querySelector('app-tab-row')).toBeNull()
    expect(text()).toContain(th.bookLinks.expenseBy)
  })

  it.each([
    [404, th.reports.link.gone],
    [422, th.reports.link.gone],
    [500, th.bookLinks.failed],
  ])('answers %i with its own words', async (status, words) => {
    open.mockRejectedValue(new HttpErrorResponse({ status }))
    await settle()
    expect(text()).toContain(words)
    expect(element().querySelector('app-period-strip')).toBeNull()
  })

  it('reads again after a failure', async () => {
    open.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }))
    await settle()
    open.mockResolvedValueOnce(book(DECEMBER, 'ธันวา'))
    fixture.componentInstance.retry()
    await settle()
    expect(text()).toContain('ธันวา')
  })
})

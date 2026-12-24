import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap } from '@angular/router'
import { BehaviorSubject } from 'rxjs'
import { TranslocoTestingModule } from '@jsverse/transloco'
import th from '@/core/i18n/th.json'
import { ReportLinkService } from '@/core/report-link'
import type { OpenedReport } from '@/core/report-link'
import { SharedReportPage } from './shared-report-page'

const HOUR_MS = 60 * 60_000

const opened: OpenedReport = {
  createdAt: new Date(2026, 11, 24, 14, 30).getTime(),
  expiresAt: new Date(2026, 11, 31, 14, 30).getTime(),
  report: {
    name: 'แมว',
    icon: 'lucideCat',
    color: '#7e22ce',
    type: 'expense',
    directOnly: false,
    period: { unit: 'month', from: '2026-12-01', to: '2026-12-31' },
    currencyCode: 'THB',
    minorUnit: 2,
    total: 40000,
    shares: [{ name: 'อาหารแมว', icon: 'lucideFish', color: '#b91c1c', amount: 40000 }],
    transactions: null,
  },
}

describe('SharedReportPage', () => {
  let fixture: ComponentFixture<SharedReportPage>
  const open = vi.fn()
  const element = () => fixture.nativeElement as HTMLElement
  const text = () => element().textContent.replace(/\s+/g, ' ')
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  beforeEach(() => {
    // The time left is counted from now.
    vi.useFakeTimers({ toFake: ['Date'], now: opened.createdAt + 5_000 })
    open.mockReset()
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
        { provide: ReportLinkService, useValue: { open } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ token: 'abc' })) },
        },
      ],
    })
    fixture = TestBed.createComponent(SharedReportPage)
  })

  afterEach(() => vi.useRealTimers())

  it('shows the report as of when it was shared, and leads nowhere', async () => {
    open.mockResolvedValue(opened)
    await settle()
    expect(open).toHaveBeenCalledExactlyOnceWith('abc')
    expect(element().querySelector('h1')?.textContent).toBe('แมว')
    expect(text()).toContain('-400.00')
    // In the total's own card, not a second heading.
    const footer = [...element().querySelectorAll('.tpn-hero dl > div')].map((part) =>
      [...part.querySelectorAll('dt, dd')].map((e) => e.textContent.trim())
    )
    expect(footer).toEqual([
      ['แชร์เมื่อ', '24 ธ.ค. 2026'],
      ['ลิงก์หมดอายุใน', '7 วัน'],
    ])
    expect(element().querySelectorAll('a')).toHaveLength(0)
    // Shared without transactions: it doesn't say there are any.
    expect(element().querySelector('.shared-transactions')).toBeNull()
  })

  it.each([
    [25 * HOUR_MS, '1 วัน'],
    [5 * HOUR_MS, '5 ชั่วโมง'],
    [HOUR_MS - 1, 'ไม่ถึง 1 ชั่วโมง'],
  ])('says how long the link still opens (%i ms: %s)', async (left, said) => {
    vi.setSystemTime(opened.expiresAt - left)
    open.mockResolvedValue(opened)
    await settle()
    expect(text()).toContain(`ลิงก์หมดอายุใน ${said}`)
  })

  it.each([404, 422])('says one thing for a link that no longer opens (%i)', async (status) => {
    open.mockRejectedValue(new HttpErrorResponse({ status }))
    await settle()
    expect(text()).toContain(th.reports.link.gone)
  })

  it('offers another try when the API is out of reach', async () => {
    open.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 })).mockResolvedValue(opened)
    await settle()
    expect(text()).toContain(th.reports.link.failed)
    const retry = [...element().querySelectorAll('button')].find(
      (b) => b.textContent.trim() === th.reports.link.retry
    )
    retry?.click()
    await settle()
    expect(text()).toContain('-400.00')
  })
})

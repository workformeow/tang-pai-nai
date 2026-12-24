import { HttpErrorResponse } from '@angular/common/http'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import th from '@/core/i18n/th.json'
import { ReportLinkService } from '@/core/report-link'
import type { SharedReport } from '@/core/report-link'
import { ReportImageService } from '@/features/reports/report-image.service'
import { ReportShareSheet } from './share-sheet'

const report: SharedReport = {
  name: 'แมว',
  icon: 'lucideCat',
  color: '#7e22ce',
  type: 'expense',
  directOnly: false,
  period: { unit: 'month', from: '2026-12-01', to: '2026-12-31' },
  currencyCode: 'THB',
  minorUnit: 2,
  total: 10000,
  shares: null,
  transactions: {
    count: 1,
    rows: [
      {
        name: 'แมว',
        icon: 'lucideCat',
        color: '#7e22ce',
        occurredOn: '2026-12-09',
        amount: 10000,
        note: 'อาหารเม็ด',
      },
    ],
  },
}

describe('ReportShareSheet, by link', () => {
  let fixture: ComponentFixture<ReportShareSheet>
  const canCall = signal(true)
  const create = vi.fn()
  const text = () => document.body.textContent.replace(/\s+/g, ' ')
  const button = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('app-sheet-frame button')].find((b) =>
      [b.textContent.trim(), b.getAttribute('aria-label')].includes(label)
    )
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }
  const openLinks = async () => {
    fixture.componentRef.setInput('open', true)
    await settle()
    button(th.reports.share.link)?.click()
    await settle()
  }
  const signedInAs = (isDemo: boolean) =>
    TestBed.inject(AuthStore).user.set({ id: 'u1', isDemo } as AuthUser)

  beforeEach(async () => {
    canCall.set(true)
    create.mockReset()
    create.mockResolvedValue({
      id: 'l1',
      token: 'abc',
      createdAt: Date.now(),
      expiresAt: Date.now() + 7 * 86_400_000,
    })
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => undefined
    // jsdom has no element scrolling.
    Element.prototype.scrollTo = vi.fn()
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: ReportLinkService, useValue: { canCall, create } },
        {
          provide: ReportImageService,
          useValue: {
            draw: async () => Promise.resolve({ blob: new Blob(['x']), transactionsTop: null }),
          },
        },
      ],
    })
    signedInAs(false)
    fixture = TestBed.createComponent(ReportShareSheet)
    fixture.componentRef.setInput('report', report)
    await settle()
  })

  afterEach(() => fixture.destroy())

  it('sends the totals only, for 7 days, unless asked for more', async () => {
    await openLinks()
    button(th.reports.link.create)?.click()
    await settle()
    expect(create).toHaveBeenCalledWith({ ...report, transactions: null }, 7)
    expect(text()).toContain(th.reports.link.created)
    expect(text()).toContain(`${location.origin}/s/abc`)
    expect(text()).toContain(th.reports.link.totalsOnly)
  })

  it('sends the transactions, for the days chosen, when they are turned on', async () => {
    await openLinks()
    document.querySelector<HTMLButtonElement>('app-sheet-frame [role="switch"]')?.click()
    const labels = document.querySelectorAll<HTMLElement>('app-sheet-frame fieldset label')
    Array.from(labels)
      .find((label) => label.textContent.trim() === '30 วัน')
      ?.click()
    await settle()
    expect(text()).toContain('อาหารเม็ด')
    button(th.reports.link.create)?.click()
    await settle()
    expect(create).toHaveBeenCalledWith(report, 30)
    expect(text()).toContain('รวมธุรกรรม 1 รายการ')
  })

  it('starts over each time it opens, and keeps its content while it closes', async () => {
    await openLinks()
    button(th.reports.link.create)?.click()
    await settle()
    fixture.componentRef.setInput('open', false)
    fixture.detectChanges()
    expect(fixture.componentInstance.created()).not.toBeNull()
    fixture.componentRef.setInput('open', true)
    fixture.detectChanges()
    expect(fixture.componentInstance.created()).toBeNull()
    expect(fixture.componentInstance.mode()).toBe('image')
    expect(fixture.componentInstance.showTransactions()).toBe(false)
  })

  it('shows a demo the link but makes none, and says why (demo rule 9)', async () => {
    signedInAs(true)
    await openLinks()
    expect(button(th.reports.link.create)?.disabled).toBe(true)
    expect(text()).toContain(th.demo.notAllowed)
    await fixture.componentInstance.createLink()
    expect(create).not.toHaveBeenCalled()
  })

  it('needs the network', async () => {
    canCall.set(false)
    await openLinks()
    expect(button(th.reports.link.create)?.disabled).toBe(true)
    expect(text()).toContain(th.reports.link.needsOnline)
  })

  it.each([
    ['the limit', 409, { code: 'REPORT_LINK_LIMIT' }, th.reports.link.limit],
    ['no answer', 0, null, th.reports.link.needsOnline],
    ['anything else', 500, {}, th.reports.link.createFailed],
  ])('says what went wrong: %s', async (_name, status, error, message) => {
    create.mockRejectedValue(new HttpErrorResponse({ status, error }))
    await openLinks()
    button(th.reports.link.create)?.click()
    await settle()
    expect(text()).toContain(message)
    expect(fixture.componentInstance.created()).toBeNull()
  })
})

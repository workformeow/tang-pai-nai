import { HttpErrorResponse } from '@angular/common/http'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { toastState } from '@spartan-ng/brain/sonner'
import { BookLinkService } from '@/core/book-link'
import th from '@/core/i18n/th.json'
import { ReportLinkService } from '@/core/report-link'
import type { ReportLink } from '@/core/report-link'
import { LinksPage } from './links-page'

const link = (id: string, name: string, withTransactions: boolean): ReportLink => ({
  id,
  name,
  period: { unit: 'month', from: '2026-12-01', to: '2026-12-31' },
  withTransactions,
  createdAt: 1,
  expiresAt: new Date(2026, 11, 31, 14, 30).getTime(),
})

describe('LinksPage', () => {
  let fixture: ComponentFixture<LinksPage>
  const canCall = signal(true)
  const list = vi.fn()
  const cancel = vi.fn()
  const books = vi.fn<BookLinkService['list']>()
  const element = () => fixture.nativeElement as HTMLElement
  const text = () => element().textContent.replace(/\s+/g, ' ')
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
      await new Promise((resolve) => setTimeout(resolve))
    }
    fixture.detectChanges()
  }
  const cancelFirst = async () => {
    element().querySelector<HTMLButtonElement>('li button')?.click()
    await settle()
  }

  beforeEach(() => {
    toastState.dismiss()
    canCall.set(true)
    list.mockReset()
    list.mockResolvedValue([link('a', 'แมว', true), link('b', 'ค่าเดินทาง', false)])
    books.mockReset()
    books.mockResolvedValue([])
    cancel.mockReset()
    cancel.mockResolvedValue(undefined)
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ReportLinkService, useValue: { canCall, list, cancel } },
        { provide: BookLinkService, useValue: { canCall, list: books } },
      ],
    })
    fixture = TestBed.createComponent(LinksPage)
  })

  afterEach(() => toastState.dismiss())

  it('lists what each link shows and until when', async () => {
    await settle()
    const rows = [...element().querySelectorAll('li')].map((li) => li.textContent)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain('แมว · ธ.ค. 2026')
    expect(rows[0]).toContain(th.reportLinks.withTransactions)
    expect(rows[0]).toContain('31 ธ.ค. 2026')
    expect(rows[1]).toContain(th.reportLinks.totalsOnly)
  })

  it('lists book links in a group of their own, by book', async () => {
    books.mockResolvedValue([
      {
        id: 'l1',
        bookId: 'trip',
        bookName: 'ทริปกองกลาง',
        walletIds: ['cash'],
        showTransactions: true,
        showNotes: false,
        showFrom: null,
        showTo: null,
        createdAt: 1,
        expiresAt: new Date(2026, 11, 31).getTime(),
      },
    ])
    await settle()
    expect(text()).toContain('สมุด (1)')
    expect(text()).toContain('รายงาน (2)')
    const row = element().querySelector('app-book-link-rows li')?.textContent
    expect(row).toContain('ทริปกองกลาง')
    expect(row).toContain(th.bookLinks.withoutNotes)
  })

  it('cancels a link; one already gone is as good as cancelled', async () => {
    await settle()
    await cancelFirst()
    expect(cancel).toHaveBeenCalledWith('a')
    expect(element().querySelectorAll('li')).toHaveLength(1)
    cancel.mockRejectedValue(new HttpErrorResponse({ status: 404 }))
    await cancelFirst()
    expect(text()).toContain(th.reportLinks.empty)
  })

  it('keeps the link when cancelling fails', async () => {
    await settle()
    cancel.mockRejectedValue(new HttpErrorResponse({ status: 500 }))
    await cancelFirst()
    expect(element().querySelectorAll('li')).toHaveLength(2)
  })

  it('says it needs the network, and reads once it is back', async () => {
    canCall.set(false)
    await settle()
    expect(text()).toContain(th.reportLinks.needsOnline)
    expect(list).not.toHaveBeenCalled()
    canCall.set(true)
    await settle()
    expect(element().querySelectorAll('li')).toHaveLength(2)
  })
})

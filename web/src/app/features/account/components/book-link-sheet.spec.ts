import { HttpErrorResponse } from '@angular/common/http'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { toastState } from '@spartan-ng/brain/sonner'
import { BookLinkService } from '@/core/book-link'
import type { BookLink } from '@/core/book-link'
import th from '@/core/i18n/th.json'
import { TransactionService } from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import { BookLinkSheet } from './book-link-sheet'

const NOW = new Date(2026, 11, 24, 15, 0).getTime()
const link: BookLink = {
  id: 'l1',
  bookId: 'trip',
  bookName: 'ทริปกองกลาง',
  walletIds: ['cash'],
  showTransactions: true,
  showNotes: false,
  showFrom: '2026-12-14',
  showTo: '2026-12-21',
  createdAt: NOW,
  expiresAt: NOW + 1000,
}
const wallet = (id: string) => ({ id, name: id, icon: 'lucideWallet', color: '#16a34a' })

describe('BookLinkSheet', () => {
  let fixture: ComponentFixture<BookLinkSheet>
  const canCall = signal(true)
  const create = vi.fn<BookLinkService['create']>()
  const update = vi.fn<BookLinkService['update']>()
  const count = vi.fn<TransactionService['count']>()
  const closed = vi.fn()
  const all = <T extends HTMLElement>(selector: string) => [
    ...document.body.querySelectorAll<T>(selector),
  ]
  const text = () => document.body.textContent.replace(/\s+/g, ' ')
  const button = (label: string) =>
    all<HTMLButtonElement>('button').find(
      (item) =>
        item.textContent.trim().startsWith(label) || item.getAttribute('aria-label') === label
    )
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }
  const row = () => all('[aria-controls="book-link-ranges"]')[0]
  const choose = async (label: string) => {
    row().click()
    await settle()
    all<HTMLButtonElement>('#book-link-ranges button')
      .find((item) => item.textContent.trim().startsWith(label))
      ?.click()
    await settle()
  }
  const date = async (index: number, day: string) => {
    const field = all<HTMLInputElement>('input[type="date"]')[index]
    field.value = day
    field.dispatchEvent(new Event('change'))
    await settle()
  }
  const show = async (state: 'create' | 'edit') => {
    fixture.componentRef.setInput(
      'state',
      state === 'edit'
        ? { view: 'edit', link }
        : { view: 'create', book: { id: 'trip', name: 'ทริปกองกลาง' } }
    )
    await settle()
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    canCall.set(true)
    for (const mock of [create, update, count, closed]) {
      mock.mockReset()
    }
    count.mockReturnValue(18)
    create.mockResolvedValue({ id: 'l1', token: 'tok', createdAt: NOW, expiresAt: NOW + 1000 })
    update.mockResolvedValue(link)
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        {
          provide: BookLinkService,
          useValue: {
            canCall,
            create,
            update,
            failure: (_: unknown, fallback: string) => fallback,
          },
        },
        { provide: TransactionService, useValue: { count } },
        { provide: WalletService, useValue: { openOf: () => [wallet('cash'), wallet('savings')] } },
      ],
    })
    fixture = TestBed.createComponent(BookLinkSheet)
    fixture.componentInstance.closed.subscribe(closed)
  })

  afterEach(() => {
    toastState.dismiss()
    fixture.destroy()
    vi.useRealTimers()
  })

  it('folds the ranges open, and closed again with what was chosen', async () => {
    await show('create')
    expect(row().textContent).toContain(th.bookLinks.rangeEvery)
    expect(row().getAttribute('aria-expanded')).toBe('false')
    row().click()
    await settle()
    expect(row().getAttribute('aria-expanded')).toBe('true')
    row().click()
    await choose(th.bookLinks.ranges.three)
    expect(row().getAttribute('aria-expanded')).toBe('false')
    expect(row().textContent).toContain('ตั้งแต่ 1 ต.ค. 2026 · 18 รายการ')
    expect(count).toHaveBeenLastCalledWith('trip', ['cash', 'savings'], {
      from: '2026-10-01',
      to: null,
    })
  })

  it('makes a link of two dates, once they are in order', async () => {
    await show('create')
    await choose(th.bookLinks.ranges.custom)
    await date(0, '2026-12-14')
    await date(1, '2026-12-10')
    expect(text()).toContain(th.transactions.customOrder)
    expect(button('สร้างลิงก์')?.disabled).toBe(true)
    await date(1, '2026-12-21')
    expect(row().textContent).toContain('14 ธ.ค. 2026 – 21 ธ.ค. 2026')
    // The form is in a drawer: its submit button sits outside it.
    await fixture.componentInstance.submit()
    await settle()
    expect(create).toHaveBeenCalledExactlyOnceWith({
      bookId: 'trip',
      days: 7,
      walletIds: ['cash', 'savings'],
      showTransactions: true,
      showNotes: true,
      showFrom: '2026-12-14',
      showTo: '2026-12-21',
    })
    expect(text()).toContain('/b/tok')
  })

  it('opens a link as it was saved; clearing its last day leaves it open-ended', async () => {
    await show('edit')
    expect(row().textContent).toContain('14 ธ.ค. 2026 – 21 ธ.ค. 2026')
    button(th.bookLinks.rangeNoEnd)?.click()
    await settle()
    expect(row().textContent).toContain('ตั้งแต่ 14 ธ.ค. 2026')
    await fixture.componentInstance.submit()
    expect(update).toHaveBeenCalledExactlyOnceWith('l1', {
      walletIds: ['cash'],
      showTransactions: true,
      showNotes: false,
      showFrom: '2026-12-14',
      showTo: null,
    })
    expect(closed).toHaveBeenCalledOnce()
  })

  it('keeps the start when its picker is cleared', async () => {
    await show('edit')
    await date(0, '')
    expect(row().textContent).toContain('14 ธ.ค. 2026 – 21 ธ.ค. 2026')
  })

  it('closes on a link that is gone, and stays open on another failure', async () => {
    await show('edit')
    update.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }))
    await fixture.componentInstance.submit()
    await settle()
    expect(text()).toContain(th.bookLinks.saveFailed)
    expect(closed).not.toHaveBeenCalled()
    update.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }))
    await fixture.componentInstance.submit()
    expect(closed).toHaveBeenCalledOnce()
  })

  it('makes nothing offline', async () => {
    canCall.set(false)
    await show('create')
    await fixture.componentInstance.submit()
    expect(create).not.toHaveBeenCalled()
    expect(text()).toContain(th.bookLinks.needsOnline)
  })
})

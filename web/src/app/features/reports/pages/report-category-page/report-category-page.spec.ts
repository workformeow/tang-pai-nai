import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap } from '@angular/router'
import { BehaviorSubject } from 'rxjs'
import th from '@/core/i18n/th.json'
import type { LocalDatabase } from '@/core/offline'
import { ReportService } from '@/core/report'
import { PageTitleStrategy } from '@/core/routing'
import type { TransactionService } from '@/core/transaction'
import { PeriodService } from '@/core/transaction'
import type { ReportImage } from '@/features/reports/report-image'
import { ReportImageService } from '@/features/reports/report-image.service'
import { setUpReports } from '@/features/reports/report-testing'
import { ReportCategoryPage } from './report-category-page'

describe('ReportCategoryPage', () => {
  let fixture: ComponentFixture<ReportCategoryPage>
  let db: LocalDatabase
  let transactions: TransactionService
  let setup: Awaited<ReturnType<typeof setUpReports>>
  const params = new BehaviorSubject(convertToParamMap({ id: 'food' }))

  const element = () => fixture.nativeElement as HTMLElement
  const text = () => element().textContent.replace(/\s+/g, ' ')
  const name = () => element().querySelector('.hero-name')?.textContent.trim()
  /** Each figure under the amount, then what it is of or from. */
  const facts = () =>
    [...element().querySelectorAll('dl > div')].map((fact) =>
      ['dd', 'dt'].map((tag) => fact.querySelector(tag)?.textContent.trim()).join(' ')
    )
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (route: Record<string, string>) => {
    params.next(convertToParamMap(route))
    fixture = TestBed.createComponent(ReportCategoryPage)
    await settle()
  }
  const title = () => TestBed.inject(PageTitleStrategy).pageTitle()

  beforeEach(async () => {
    setup = await setUpReports([{ provide: ActivatedRoute, useValue: { paramMap: params } }])
    ;({ db, transactions } = setup)
  })

  afterEach(() => {
    fixture.destroy()
    db.close()
  })

  it('shows a parent: its total and share, the period before, its children and its own money by its own name (Q4–Q5, E4)', async () => {
    await open({ id: 'food' })
    expect(title()).toBe('food')
    // Baht goes without saying: the Reports tab's card names it.
    expect(element().querySelector('.tpn-hero app-currency-flag')).toBeNull()
    expect(name()).toBe('food')
    expect(text()).not.toContain('THB')
    expect(text()).toContain('-1,300.00')
    // H3: its share of the type, and the change from the period before (E4).
    expect(facts()).toEqual(['89.7% ของรายจ่าย', 'มากขึ้น 900.00 จาก ก.ย. 2026'])
    const rows = [...element().querySelectorAll<HTMLAnchorElement>('app-report-share-list a')]
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/reports/category/food/direct',
      '/reports/category/food/coffee',
    ])
    // The parent's own money goes by the parent's name, with no hint line (owner, 2026-12).
    expect(rows[0].querySelector('.truncate')?.textContent.trim()).toBe('food')
    expect(rows[0].querySelectorAll('.truncate')).toHaveLength(1)
    // Counted rows of the parent and its child only (the left-out one is on its own page).
    expect(text()).toContain('ธุรกรรม 2 รายการ')
    expect(element().querySelectorAll('app-report-day-list li')).toHaveLength(2)
  })

  it('shows only the money on the parent itself for "direct", and only the child for a sub-category', async () => {
    await open({ id: 'food', sub: 'direct' })
    // Option C (owner, 2026-12): the parent's name, and a tag for what it leaves out.
    expect(title()).toBe('food')
    expect(name()).toBe('food')
    expect(element().querySelector('.hero-tag')?.textContent.trim()).toBe(th.reports.directOnly)
    expect(text()).toContain('-1,000.00')
    expect(facts()[0]).toBe('76.9% ของfood')
    expect(element().querySelector('app-report-share-list')).toBeNull()
    expect(text()).toContain('ข้าวกล่อง')
    fixture.destroy()
    await open({ id: 'food', sub: 'coffee' })
    expect(title()).toBe('coffee')
    expect(element().querySelector('.hero-tag')).toBeNull()
    expect(text()).toContain('food › coffee')
    expect(element().querySelectorAll('app-report-day-list li')).toHaveLength(1)
  })

  it('shows its share alone when the period before had nothing', async () => {
    await open({ id: 'fun' })
    expect(facts()).toEqual(['10.3% ของรายจ่าย'])
  })

  it('shares a picture without the share of all spending or the change; transactions only when asked', async () => {
    const drawn: ReportImage[] = []
    vi.spyOn(TestBed.inject(ReportImageService), 'draw').mockImplementation(async (image) => {
      drawn.push(image)
      return Promise.resolve({ blob: new Blob(['x']), transactionsTop: null })
    })
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => undefined
    await open({ id: 'food' })
    const shareButton = `button[aria-label="${th.reports.share.title}"]`
    element().querySelector<HTMLButtonElement>(shareButton)?.click()
    await settle()
    const [image] = drawn
    // Not just hidden: they aren't in it.
    expect(image.transactions).toBeNull()
    expect(image).toMatchObject({
      name: 'food',
      period: 'ต.ค. 2026',
      currencyCode: 'THB',
      amount: '-1,300.00',
      tone: 'expense',
      tag: null,
    })
    expect(image.shares?.rows.map((row) => row.money)).toEqual(['1,000.00', '300.00'])
    document.querySelector<HTMLButtonElement>('app-sheet-frame [role="switch"]')?.click()
    await settle()
    const whole = drawn.at(-1)
    expect(whole?.transactions?.days.map((day) => day.total)).toEqual(['-300.00', '-1,000.00'])
    expect(whole?.transactions?.more).toBeNull()
    const said = JSON.stringify(whole)
    expect(said).not.toContain('89.7')
    expect(said).not.toContain('900.00')
  })

  it('gives out figures only: no ids, wallets, share of all spending or change', async () => {
    await open({ id: 'food' })
    const report = fixture.componentInstance.shareReport()
    expect(report).toEqual({
      name: 'food',
      icon: 'lucideShapes',
      color: '#475569',
      type: 'expense',
      directOnly: false,
      period: { unit: 'month', from: '2026-10-01', to: '2026-10-31' },
      currencyCode: 'THB',
      minorUnit: 2,
      total: 130000,
      shares: [
        { name: 'food', icon: 'lucideShapes', color: '#475569', amount: 100000 },
        { name: 'coffee', icon: 'lucideShapes', color: '#475569', amount: 30000 },
      ],
      transactions: {
        count: 2,
        rows: [
          {
            name: 'coffee',
            icon: 'lucideShapes',
            color: '#475569',
            occurredOn: '2026-10-06',
            amount: 30000,
            note: '',
          },
          {
            name: 'food',
            icon: 'lucideShapes',
            color: '#475569',
            occurredOn: '2026-10-05',
            amount: 100000,
            note: 'ข้าวกล่อง',
          },
        ],
      },
    })
  })

  it('opens the transaction sheet from a row', async () => {
    await open({ id: 'food', sub: 'direct' })
    element().querySelector<HTMLButtonElement>('app-report-day-list button')?.click()
    expect(transactions.sheet()).toEqual({ mode: 'edit', id: 't3' })
  })

  it('follows the period and says when it has nothing', async () => {
    await open({ id: 'food' })
    TestBed.inject(PeriodService).select(0)
    await settle()
    expect(text()).toContain(th.reports.noneInPeriod)
    // Nothing to share.
    expect(element().querySelector(`button[aria-label="${th.reports.share.title}"]`)).toBeNull()
  })

  it('names a currency that is not baht: its amounts would read as baht', async () => {
    setup.wallet('usd', { currencyCode: 'USD', sortOrder: 3 })
    setup.transaction('2026-10-11', 'food', 700, { walletId: 'usd' })
    TestBed.inject(ReportService).chosenCurrency.set('USD')
    await open({ id: 'food' })
    expect(element().querySelector('.tpn-hero app-currency-flag')).not.toBeNull()
    expect(text()).toContain('USD')
    expect(text()).toContain('-7.00')
  })

  it('slides what is under the card to the chosen period, one with no rows too', async () => {
    await open({ id: 'food' })
    const card = element().querySelector('.tpn-hero')
    const below = card?.nextElementSibling
    if (!below) {
      throw new Error('nothing under the card')
    }
    const animate = vi.fn(() => ({ cancel: vi.fn() }) as unknown as Animation)
    below.animate = animate
    TestBed.inject(PeriodService).select(0)
    await settle()
    expect(animate).toHaveBeenCalledOnce()
    expect(below.textContent).toContain(th.reports.noneInPeriod)
    expect(element().querySelector('.tpn-hero')).toBe(card)
  })

  it('says so for a category that is gone, or a child under another parent', async () => {
    await open({ id: 'nope' })
    expect(text()).toContain(th.reports.notFound)
    fixture.destroy()
    await open({ id: 'fun', sub: 'coffee' })
    expect(text()).toContain(th.reports.notFound)
  })

  it('gives the header its title back when it closes', async () => {
    await open({ id: 'food' })
    fixture.destroy()
    expect(title()).not.toBe('food')
  })
})

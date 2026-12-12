import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { BookService } from '@/core/book'
import th from '@/core/i18n/th.json'
import { NavHistory } from '@/core/routing'
import { ThemeService } from '@/core/theme'
import type { StyleId } from '@/core/theme'
import { TransactionService } from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import { BottomTabBar } from './bottom-tab-bar'

describe('BottomTabBar', () => {
  const hasWallet = signal(false)
  const current = signal<{ id: string } | null>(null)
  const isShared = signal(false)
  const canWrite = signal(true)
  const style = signal<StyleId>('liquid-glass')
  const tab = signal('transactions')
  const open = vi.fn()

  const render = () => {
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
        { provide: WalletService, useValue: { hasWallet } },
        { provide: BookService, useValue: { current, isShared, canWrite } },
        { provide: TransactionService, useValue: { open } },
        { provide: ThemeService, useValue: { style } },
        { provide: NavHistory, useValue: { tab } },
      ],
    })
    const fixture = TestBed.createComponent(BottomTabBar)
    fixture.detectChanges()
    return fixture
  }
  const plus = (element: HTMLElement) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${th.nav.add}"]`)

  beforeEach(() => {
    open.mockClear()
    isShared.set(false)
    canWrite.set(true)
    tab.set('transactions')
  })

  // The ➕ and the invitations dot work the same in both styles.
  describe.each<StyleId>(['classic', 'liquid-glass'])('in %s', (id) => {
    beforeEach(() => style.set(id))

    it('sends ➕ to the Transactions tab while there is no book or wallet (wallet rule 12)', () => {
      hasWallet.set(false)
      current.set({ id: 'p1' })
      const fixture = render()
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true)
      plus(fixture.nativeElement as HTMLElement)?.click()
      expect(navigate).toHaveBeenCalledWith(['/transactions'])
      expect(open).not.toHaveBeenCalled()
    })

    it('opens the transaction form once the book has a wallet', () => {
      hasWallet.set(true)
      current.set({ id: 'p1' })
      const fixture = render()
      plus(fixture.nativeElement as HTMLElement)?.click()
      expect(open).toHaveBeenCalledWith({ mode: 'create' })
    })

    it("turns ➕ off in a shared book that can't be written now (sharing rule 10)", () => {
      hasWallet.set(true)
      current.set({ id: 'pz' })
      isShared.set(true)
      canWrite.set(false)
      const fixture = render()
      const button = plus(fixture.nativeElement as HTMLElement)
      expect(button?.disabled).toBe(true)
      canWrite.set(true)
      fixture.detectChanges()
      expect(button?.disabled).toBe(false)
    })

    it('puts a dot on the Account tab while invitations to me wait (sharing.md)', () => {
      const fixture = render()
      const element = fixture.nativeElement as HTMLElement
      expect(element.querySelector('[data-testid="account-dot"]')).toBeNull()
      fixture.componentRef.setInput('accountDot', true)
      fixture.detectChanges()
      const dot = element.querySelector('[data-testid="account-dot"]')
      expect(dot?.closest('a')?.getAttribute('href')).toBe('/account')
      expect(element.textContent).toContain(th.sharing.invitesPending)
    })
  })

  it('Classic: marks the active tab by colour and weight only, with no pill behind the icon', () => {
    style.set('classic')
    const fixture = render()
    const link = (fixture.nativeElement as HTMLElement).querySelector('a[href="/wallets"]')
    expect(link?.className).toContain('[&.active]:text-brand')
    expect(link?.innerHTML).not.toContain('bg-muted')
    expect(link?.textContent).toContain(th.nav.wallets)
  })

  it('Liquid Glass: icon-only tabs named for screen readers, ➕ after the last tab', () => {
    style.set('liquid-glass')
    const fixture = render()
    const element = fixture.nativeElement as HTMLElement
    const links = [...element.querySelectorAll('a')]
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      th.nav.transactions,
      th.nav.wallets,
      th.nav.reports,
      th.nav.account,
    ])
    expect(links.every((link) => link.textContent.trim() === '')).toBe(true)
    const nav = element.querySelector('nav')
    expect(nav?.lastElementChild).toBe(plus(element))
  })

  it('Liquid Glass: the lens sits under the lit tab and hides when none is lit', () => {
    style.set('liquid-glass')
    tab.set('reports')
    const fixture = render()
    const lens = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.tpn-lg-lens')
    expect(lens?.style.getPropertyValue('--tab')).toBe('2')
    expect(lens?.classList.contains('hidden')).toBe(false)
    tab.set('')
    fixture.detectChanges()
    expect(lens?.classList.contains('hidden')).toBe(true)
  })
})

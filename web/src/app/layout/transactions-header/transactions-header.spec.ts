import { computed, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { BookService } from '@/core/book'
import th from '@/core/i18n/th.json'
import { SyncService } from '@/core/offline'
import type { SyncStatus } from '@/core/offline'
import { TransactionService } from '@/core/transaction'
import type { Wallet } from '@/core/wallet'
import { TransactionsHeader } from './transactions-header'

describe('TransactionsHeader', () => {
  let fixture: ComponentFixture<TransactionsHeader>
  const viewWallet = signal<Wallet | null>(null)
  const walletSheet = signal(false)

  const element = () => fixture.nativeElement as HTMLElement
  const switcher = () =>
    element().querySelector<HTMLElement>(`:scope > button[aria-haspopup="dialog"]`)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    viewWallet.set(null)
    walletSheet.set(false)
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: TransactionService, useValue: { viewWallet, walletSheet } },
        {
          provide: BookService,
          useValue: {
            current: signal(null),
            isShared: signal(false),
            switchSheet: signal(false),
            rejectedItems: computed(() => []),
          },
        },
        {
          provide: SyncService,
          useValue: { status: signal<SyncStatus>('synced'), pendingCount: signal(0) },
        },
      ],
    })
    fixture = TestBed.createComponent(TransactionsHeader)
    await settle()
  })

  afterEach(() => fixture.destroy())

  it('names the wallet in view and opens the wallet switcher', async () => {
    expect(switcher()?.textContent).toContain(th.transactions.allWallets)
    viewWallet.set({ name: 'เงินสด', icon: 'lucideWallet', color: '#16a34a' } as Wallet)
    await settle()
    expect(switcher()?.textContent).toContain('เงินสด')
    switcher()?.click()
    expect(walletSheet()).toBe(true)
  })

  it('has no menu: what it held is on the Finance tab, in ➕ and on the period strip', () => {
    expect(element().querySelector('[aria-haspopup="menu"]')).toBeNull()
  })
})

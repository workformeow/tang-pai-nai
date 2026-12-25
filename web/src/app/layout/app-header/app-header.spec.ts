import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { BookService } from '@/core/book'
import th from '@/core/i18n/th.json'
import { NavHistory, PageTitleStrategy } from '@/core/routing'
import { WalletService } from '@/core/wallet'
import { AppHeader } from './app-header'

describe('AppHeader', () => {
  const setup = async () => {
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
        { provide: PageTitleStrategy, useValue: { pageTitle: signal('') } },
        { provide: NavHistory, useValue: { back: vi.fn() } },
        { provide: BookService, useValue: { current: signal(null), ready: signal(false) } },
        { provide: WalletService, useValue: { hasWallet: signal(false) } },
      ],
    })
    // The parts inside it have specs of their own.
    TestBed.overrideComponent(AppHeader, {
      set: { imports: [], template: '', schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    })
    await TestBed.compileComponents()
    const fixture = TestBed.createComponent(AppHeader)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    /** Moves the page's top to `top` (negative once scrolled) and tells the header. */
    const pageTop = (top: number) => {
      vi.spyOn(document.documentElement, 'getBoundingClientRect').mockReturnValue({
        top,
      } as DOMRect)
      window.dispatchEvent(new Event('scroll'))
      fixture.detectChanges()
    }
    return { host, pageTop }
  }

  afterEach(() => vi.restoreAllMocks())

  it('is marked scrolled only while content is under it', async () => {
    const { host, pageTop } = await setup()
    expect(host.classList).not.toContain('tpn-scrolled')
    pageTop(-120)
    expect(host.classList).toContain('tpn-scrolled')
    pageTop(0)
    expect(host.classList).not.toContain('tpn-scrolled')
  })

  it('stays clear while iOS bounces the page down past its top', async () => {
    const { host, pageTop } = await setup()
    pageTop(80)
    expect(host.classList).not.toContain('tpn-scrolled')
  })
})

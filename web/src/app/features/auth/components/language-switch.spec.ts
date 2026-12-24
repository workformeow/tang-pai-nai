import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import en from '@/core/i18n/en.json'
import th from '@/core/i18n/th.json'
import { LanguageSwitch } from './language-switch'

describe('LanguageSwitch', () => {
  beforeEach(() => {
    localStorage.removeItem('tpn-lang')
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th, en },
          translocoConfig: {
            availableLangs: ['th', 'en'],
            defaultLang: 'th',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
    })
  })
  afterEach(() => {
    localStorage.removeItem('tpn-lang')
    document.documentElement.lang = 'th'
  })

  it('slides its thumb to the language in use', async () => {
    const fixture = TestBed.createComponent(LanguageSwitch)
    const element = fixture.nativeElement as HTMLElement
    const place = () =>
      element.querySelector<HTMLElement>('app-switch-thumb')?.style.getPropertyValue('--place')
    const pressed = () => element.querySelector('[aria-pressed="true"]')?.textContent.trim()
    await fixture.whenStable()
    expect([pressed(), place()]).toEqual(['TH', '0'])

    element.querySelector<HTMLButtonElement>('button[lang="en"]')?.click()
    await vi.waitFor(async () => {
      await fixture.whenStable()
      expect([pressed(), place()]).toEqual(['EN', '1'])
    })
    expect(document.documentElement.lang).toBe('en')
  })
})

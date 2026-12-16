import { Component } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import th from '@/core/i18n/th.json'
import { SessionEndedPage } from './session-ended-page'

@Component({ template: '' })
class Blank {}

describe('SessionEndedPage', () => {
  let router: Router
  let store: AuthStore

  /** Lands on the page the way the interceptor sends the user there. */
  const open = async (query = '') => {
    await router.navigateByUrl(`/auth/session-ended${query}`)
    const fixture = TestBed.createComponent(SessionEndedPage)
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    return {
      heading: element.querySelector('h1')?.textContent.trim(),
      link: element.querySelector('a')?.getAttribute('href'),
    }
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th', 'en'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([
          { path: 'auth/session-ended', component: Blank },
          { path: 'auth/sign-in', component: Blank },
        ]),
      ],
    }).compileComponents()
    router = TestBed.inject(Router)
    store = TestBed.inject(AuthStore)
  })

  it('says the session expired and signs in back to the page the user was on', async () => {
    store.clear('expired')

    const { heading, link } = await open('?returnUrl=%2Ftransactions')

    expect(heading).toBe(th.sessionEnded.expiredHeading)
    expect(link).toBe('/auth/sign-in?returnUrl=%2Ftransactions')
  })

  it('says the device was signed out and starts sign-in afresh (its data is gone)', async () => {
    store.clear('revoked')

    const { heading, link } = await open('?returnUrl=%2Ftransactions')

    expect(heading).toBe(th.sessionEnded.revokedHeading)
    expect(link).toBe('/auth/sign-in')
  })

  it('never carries an outside address as the return page', async () => {
    store.clear('expired')

    const { link } = await open('?returnUrl=%2F%2Fevil.example')

    expect(link).toBe('/auth/sign-in')
  })
})

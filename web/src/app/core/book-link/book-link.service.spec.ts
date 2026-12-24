import { HttpErrorResponse, provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { SKIP_AUTH_REFRESH } from '@/core/auth'
import { NetworkStatusService } from '@/core/network'
import { BookLinkService } from './book-link.service'
import type { BookLinkView } from './book-link.type'

const envelope = (data?: unknown) => ({ message: 'ok', timestamp: '', data })
const view: BookLinkView = {
  walletIds: ['w1'],
  showTransactions: true,
  showNotes: false,
  showFrom: '2026-12-14',
  showTo: '2026-12-21',
}

describe('BookLinkService', () => {
  let service: BookLinkService
  let http: HttpTestingController
  const network = { isOnline: signal(true), serverReachable: signal(true) }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NetworkStatusService, useValue: network },
      ],
    })
    service = TestBed.inject(BookLinkService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('opens with the token in the body, never in the address, and without a session', async () => {
    const range = { from: '2026-12-01', to: '2026-12-31' }
    const opened = service.open('secret-token', range, true)
    const { request } = http.expectOne('/api/book-links/open')
    expect(request.method).toBe('POST')
    expect(request.body).toEqual({ token: 'secret-token', range, wholeIfShort: true })
    // A reader's 401 must not send them to sign in.
    expect(request.context.get(SKIP_AUTH_REFRESH)).toBe(true)
    void opened.catch(() => undefined)
  })

  it('changes what a link shows and its life apart', async () => {
    const updated = service.update('l1', view)
    const first = http.expectOne('/api/book-links/l1')
    expect(first.request.method).toBe('PATCH')
    expect(first.request.body).toEqual(view)
    first.flush(envelope({ id: 'l1' }))
    await updated

    const renewed = service.renew('l1', 30)
    const second = http.expectOne('/api/book-links/l1')
    expect(second.request.body).toEqual({ days: 30 })
    second.flush(envelope({ id: 'l1' }))
    await renewed
  })

  it('says why a call failed', () => {
    const failed = (status: number, code?: string) =>
      service.failure(new HttpErrorResponse({ status, error: { message: 'x', code } }), 'fallback')
    expect(failed(409, 'BOOK_LINK_LIMIT')).toBe('reports.link.limit')
    expect(failed(409, 'BOOK_LINK_WALLETS_INVALID')).toBe('bookLinks.walletsInvalid')
    expect(failed(0)).toBe('bookLinks.needsOnline')
    expect(failed(404)).toBe('fallback')
  })
})

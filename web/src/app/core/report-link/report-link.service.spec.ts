import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { SKIP_AUTH_REFRESH } from '@/core/auth'
import { NetworkStatusService } from '@/core/network'
import { ReportLinkService } from './report-link.service'
import type { SharedReport } from './report-link.type'

const envelope = (data?: unknown) => ({ message: 'ok', timestamp: '', data })

describe('ReportLinkService', () => {
  let service: ReportLinkService
  let http: HttpTestingController
  const network = { isOnline: signal(true), serverReachable: signal(true) }

  beforeEach(() => {
    network.isOnline.set(true)
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NetworkStatusService, useValue: network },
      ],
    })
    service = TestBed.inject(ReportLinkService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('opens with the token in the body, never in the address, and without a session', async () => {
    const opened = service.open('secret-token')
    const { request } = http.expectOne('/api/report-links/open')
    expect(request.method).toBe('POST')
    expect(request.body).toEqual({ token: 'secret-token' })
    // A reader's 401 must not send them to sign in.
    expect(request.context.get(SKIP_AUTH_REFRESH)).toBe(true)
    http.match(() => true)
    void opened.catch(() => undefined)
  })

  it('creates, lists and cancels', async () => {
    const report = { name: 'แมว' } as SharedReport
    const created = service.create(report, 7)
    const post = http.expectOne('/api/report-links')
    expect(post.request.body).toEqual({ report, days: 7 })
    post.flush(envelope({ id: 'l1', token: 't', createdAt: 1, expiresAt: 2 }))
    await expect(created).resolves.toMatchObject({ token: 't' })

    const list = service.list()
    http.expectOne('/api/report-links').flush(envelope([]))
    await expect(list).resolves.toEqual([])

    const cancelled = service.cancel('l1')
    const remove = http.expectOne('/api/report-links/l1')
    expect(remove.request.method).toBe('DELETE')
    remove.flush(envelope())
    await cancelled
  })

  it('can call only while the API is in reach', () => {
    expect(service.canCall()).toBe(true)
    network.isOnline.set(false)
    expect(service.canCall()).toBe(false)
  })
})

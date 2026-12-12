import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { openE2eApp } from '@/app.fixture'
import type { E2eApp } from '@/app.fixture'
import { env } from '@/core/config'
import { HttpStatus } from '@/shared/consts'
import type { AppResponse } from '@/shared/types'
import { REFRESH_COOKIE } from './auth.const'
import type { AuthSessionData, AuthUserData } from './auth.type'
import type { Express } from 'express'

// One journey through the real createApp(): sign in with an email code, use the session, refresh
// it through the cookie, sign out. The rules are in the auth service and controller tests.

const EMAIL = 'e2e@example.com'

let e2e: E2eApp
let app: Express

beforeAll(async () => {
  e2e = await openE2eApp('auth-e2e')
  app = e2e.app
})

afterAll(() => {
  e2e.close()
})

/** Asks for a sign-in code and reads it from the console email provider (tests use it). */
const requestCode = async () => {
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  try {
    const res = await request(app).post('/auth/email/start').send({ email: EMAIL, lang: 'en' })
    expect(res.status).toBe(HttpStatus.ACCEPTED)
    const printed = stdout.mock.calls.map(([chunk]) => String(chunk)).join('')
    return /Code {2}(\d{6})$/m.exec(printed)?.[1]
  } finally {
    stdout.mockRestore()
  }
}

/** `__Host-rt=<token>` from a response's `Set-Cookie`, ready to send back as `Cookie`. */
const refreshCookieOf = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=`))
    ?.split(';')[0]

const sessionOf = (res: request.Response) => (res.body as AppResponse<AuthSessionData>).data

describe('auth API', () => {
  it('signs in with an email code, refreshes through the cookie and signs out', async () => {
    const code = await requestCode()
    expect(code).toMatch(/^\d{6}$/)

    const signedIn = await request(app).post('/auth/email/verify').send({ email: EMAIL, code })
    expect(signedIn.status).toBe(HttpStatus.OK)
    const cookie = refreshCookieOf(signedIn)
    expect(cookie).toBeDefined()

    const me = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${sessionOf(signedIn)?.accessToken}`)
    expect(me.status).toBe(HttpStatus.OK)
    expect((me.body as AppResponse<AuthUserData>).data?.email).toBe(EMAIL)

    const refreshed = await request(app)
      .post('/auth/refresh')
      .set('Origin', env.WEB_ORIGIN)
      .set('Cookie', cookie ?? '')
    expect(refreshed.status).toBe(HttpStatus.OK)
    expect(sessionOf(refreshed)?.accessToken).toEqual(expect.any(String))
    const rotated = refreshCookieOf(refreshed)
    expect(rotated).not.toBe(cookie)

    const signedOut = await request(app)
      .post('/auth/sign-out')
      .set('Origin', env.WEB_ORIGIN)
      .set('Cookie', rotated ?? '')
    expect(signedOut.status).toBe(HttpStatus.OK)

    const afterSignOut = await request(app)
      .post('/auth/refresh')
      .set('Origin', env.WEB_ORIGIN)
      .set('Cookie', rotated ?? '')
    expect(afterSignOut.status).toBe(HttpStatus.UNAUTHORIZED)
  })
})

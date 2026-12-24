import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { ERRORS, HttpStatus, SUCCESS } from '@/shared/consts'
import type { AppResponse } from '@/shared/types'
import { createApp } from './app'

// App-level wiring only; each feature's routes are covered by its own controller tests.
const app = createApp()

describe('createApp', () => {
  it('serves /health', async () => {
    const res = await request(app).get('/health')
    const body = res.body as AppResponse<undefined>

    expect(res.status).toBe(HttpStatus.OK)
    expect(body.message).toBe(SUCCESS.OK)
  })

  it('turns a malformed JSON body into a 400', async () => {
    const res = await request(app)
      .post('/sync/push')
      .set('Content-Type', 'application/json')
      .send('{"ops": ')
    const body = res.body as AppResponse<undefined>

    expect(res.status).toBe(HttpStatus.BAD_REQUEST)
    expect(body.message).toBe(ERRORS.INVALID_JSON_BODY)
  })

  it('takes a long report to share, but keeps the usual limit elsewhere', async () => {
    const body = { note: 'x'.repeat(200_000) }
    // Read whole, then refused for want of a sign-in.
    expect((await request(app).post('/report-links').send(body)).status).toBe(
      HttpStatus.UNAUTHORIZED
    )
    // Refused by the parser, before anyone asks who is calling.
    expect((await request(app).post('/sync/push').send(body)).status).not.toBe(
      HttpStatus.UNAUTHORIZED
    )
  })

  it('answers a JSON 404 for an unknown path', async () => {
    const res = await request(app).get('/unknown')
    const body = res.body as AppResponse<undefined>

    expect(res.status).toBe(HttpStatus.NOT_FOUND)
    expect(body.message).toBe(ERRORS.notFound('Route'))
  })

  it('answers a JSON 404 for a method the path does not have', async () => {
    const res = await request(app).put('/health')
    const body = res.body as AppResponse<undefined>

    expect(res.status).toBe(HttpStatus.NOT_FOUND)
    expect(body.message).toBe(ERRORS.notFound('Route'))
  })
})

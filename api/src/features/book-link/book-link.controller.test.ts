import express from 'express'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { errorHandler } from '@/core/http'
import { accessTokens } from '@/core/security'
import { HttpStatus } from '@/shared/consts'
import type { AppResponse } from '@/shared/types'
import { createBookLinkController } from './book-link.controller'
import { ALL_DAYS, ID, setUpBookLinks, VIEW } from './book-link.fixture'
import { createBookLinkRouter } from './book-link.routes'
import type { BookLink, OpenedBook } from './book-link.entity'
import type { CreatedBookLink } from './book-link.type'

// The HTTP side of /book-links (auth, validation, envelopes). The rules are in
// book-link.service.test.ts.
let setup: Awaited<ReturnType<typeof setUpBookLinks>>
let app: express.Express

beforeEach(async () => {
  setup = await setUpBookLinks()
  app = express()
  app.use(express.json())
  app.use(
    '/book-links',
    createBookLinkRouter(createBookLinkController(setup.service), setup.repo.isDemo)
  )
  app.use(errorHandler)
})

afterEach(() => {
  setup.close()
})

const bearer = async (userId: string) =>
  `Bearer ${await accessTokens.sign({ sub: userId, sid: 'family-1' })}`
const BODY = { bookId: ID.trip, days: 7, ...VIEW }

const create = async (body: object, userId: string = ID.alice) =>
  request(app)
    .post('/book-links')
    .set('Authorization', await bearer(userId))
    .send(body)
const patch = async (id: string, body: object, userId: string = ID.alice) =>
  request(app)
    .patch(`/book-links/${id}`)
    .set('Authorization', await bearer(userId))
    .send(body)
const open = async (body: object) => request(app).post('/book-links/open').send(body)

describe('/book-links', () => {
  it('needs a sign-in for everything but opening', async () => {
    const calls = [
      request(app).get('/book-links'),
      request(app).post('/book-links').send(BODY),
      request(app).patch(`/book-links/${ID.nothing}`).send({ days: 7 }),
      request(app).delete(`/book-links/${ID.nothing}`),
    ]
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(HttpStatus.UNAUTHORIZED)
    }
  })

  it('creates (201), opens without a sign-in and uncached, lists, changes and cancels', async () => {
    const created = await create(BODY)
    expect(created.status).toBe(HttpStatus.CREATED)
    const link = (created.body as AppResponse<CreatedBookLink>).data
    if (!link) {
      throw new Error('no link')
    }

    const opened = await open({ token: link.token, range: ALL_DAYS })
    expect(opened.status).toBe(HttpStatus.OK)
    expect(opened.headers['cache-control']).toBe('no-store')
    expect((opened.body as AppResponse<OpenedBook>).data?.book.name).toBe('ทริปกองกลาง')

    const auth = await bearer(ID.alice)
    const listed = await request(app).get('/book-links').set('Authorization', auth)
    expect((listed.body as AppResponse<BookLink[]>).data?.map((row) => row.id)).toEqual([link.id])
    expect(JSON.stringify(listed.body)).not.toContain(link.token)

    const view = await patch(link.id, { ...VIEW, showNotes: false })
    expect((view.body as AppResponse<BookLink>).data?.showNotes).toBe(false)
    const renewed = await patch(link.id, { days: 30 })
    expect((renewed.body as AppResponse<BookLink>).data?.expiresAt).toBeGreaterThan(link.expiresAt)

    const removed = await request(app).delete(`/book-links/${link.id}`).set('Authorization', auth)
    expect(removed.status).toBe(HttpStatus.OK)
    const gone = await open({ token: link.token, range: ALL_DAYS })
    const unknown = await open({ token: 'x', range: ALL_DAYS })
    expect(gone.status).toBe(HttpStatus.NOT_FOUND)
    const said = (res: request.Response) => (res.body as AppResponse<undefined>).message
    expect(said(gone)).toBe(said(unknown))
  })

  it('refuses a demo account', async () => {
    expect((await create(BODY, ID.demo)).status).toBe(HttpStatus.FORBIDDEN)
    expect((await patch(ID.nothing, { days: 7 }, ID.demo)).status).toBe(HttpStatus.FORBIDDEN)
  })

  it.each([
    ['another life', { days: 365 }],
    ['no wallet', { walletIds: [] }],
    ['a day that is not one', { showFrom: '2026-13-01' }],
    ['an end before its start', { showFrom: '2026-12-21', showTo: '2026-12-14' }],
  ])('refuses to make one with %s (422)', async (_name, change) => {
    expect((await create({ ...BODY, ...change })).status).toBe(HttpStatus.UNPROCESSABLE_ENTITY)
  })

  it.each([
    ['part of the view', { showNotes: false }],
    ['the view and a life at once', { ...VIEW, days: 7 }],
    ['an end before its start', { ...VIEW, showFrom: '2026-12-21', showTo: '2026-12-14' }],
  ])('refuses to change %s (422)', async (_name, body) => {
    expect((await patch(ID.nothing, body)).status).toBe(HttpStatus.UNPROCESSABLE_ENTITY)
  })

  it.each([
    ['no token', { range: ALL_DAYS }],
    ['no range', { token: 'x' }],
    ['a month for a day', { token: 'x', range: { from: '2026-12', to: null } }],
    ['days in reverse', { token: 'x', range: { from: '2026-12-02', to: '2026-12-01' } }],
  ])('refuses to open with %s (422)', async (_name, body) => {
    expect((await open(body)).status).toBe(HttpStatus.UNPROCESSABLE_ENTITY)
  })
})

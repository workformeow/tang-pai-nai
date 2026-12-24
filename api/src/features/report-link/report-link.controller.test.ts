import express from 'express'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { errorHandler } from '@/core/http'
import { accessTokens } from '@/core/security'
import { HttpStatus } from '@/shared/consts'
import type { AppResponse } from '@/shared/types'
import { REPORT_LINK_BODY_LIMIT, REPORT_LINK_LIMITS as L } from './report-link.const'
import { createReportLinkController } from './report-link.controller'
import { ID, REPORT, ROW, setUpReportLinks } from './report-link.fixture'
import { createReportLinkRouter } from './report-link.routes'
import type { OpenedReport, ReportLink } from './report-link.entity'
import type { CreatedReportLink } from './report-link.type'

// The HTTP side of /report-links (auth, validation, envelopes). The rules are in
// report-link.service.test.ts.
let setup: Awaited<ReturnType<typeof setUpReportLinks>>
let app: express.Express

beforeEach(async () => {
  setup = await setUpReportLinks()
  app = express()
  app.use(express.json({ limit: REPORT_LINK_BODY_LIMIT }))
  app.use(
    '/report-links',
    createReportLinkRouter(createReportLinkController(setup.service), setup.repo.isDemo)
  )
  app.use(errorHandler)
})

afterEach(() => {
  setup.close()
})

const bearer = async (userId: string) =>
  `Bearer ${await accessTokens.sign({ sub: userId, sid: 'family-1' })}`

const create = async (body: object, userId: string = ID.alice) =>
  request(app)
    .post('/report-links')
    .set('Authorization', await bearer(userId))
    .send(body)

const open = async (token: unknown) => request(app).post('/report-links/open').send({ token })

describe('/report-links', () => {
  it('needs a sign-in for everything but opening', async () => {
    const calls = [
      request(app).get('/report-links'),
      request(app).post('/report-links').send({ days: 7, report: REPORT }),
      request(app).delete(`/report-links/${ID.nothing}`),
    ]
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(HttpStatus.UNAUTHORIZED)
    }
  })

  it('creates (201), opens without a sign-in and uncached, lists and cancels', async () => {
    const created = await create({ days: 7, report: REPORT })
    expect(created.status).toBe(HttpStatus.CREATED)
    const link = (created.body as AppResponse<CreatedReportLink>).data
    if (!link) {
      throw new Error('no link')
    }

    const opened = await open(link.token)
    expect(opened.status).toBe(HttpStatus.OK)
    expect(opened.headers['cache-control']).toBe('no-store')
    expect((opened.body as AppResponse<OpenedReport>).data?.report).toEqual(REPORT)

    const auth = await bearer(ID.alice)
    const listed = await request(app).get('/report-links').set('Authorization', auth)
    expect((listed.body as AppResponse<ReportLink[]>).data?.map((row) => row.id)).toEqual([link.id])
    expect(JSON.stringify(listed.body)).not.toContain(link.token)

    const removed = await request(app).delete(`/report-links/${link.id}`).set('Authorization', auth)
    expect(removed.status).toBe(HttpStatus.OK)
    expect((await open(link.token)).status).toBe(HttpStatus.NOT_FOUND)
  })

  it('answers the same for a cancelled and an unknown token', async () => {
    const link = await setup.service.create(ID.alice, REPORT, 7)
    await setup.service.remove(ID.alice, link.id)
    const [cancelled, unknown] = [await open(link.token), await open('x')]
    const said = (res: request.Response) => (res.body as AppResponse<undefined>).message
    expect(unknown.status).toBe(cancelled.status)
    expect(said(unknown)).toBe(said(cancelled))
  })

  it('refuses a demo account', async () => {
    const res = await create({ days: 7, report: REPORT }, ID.demo)
    expect(res.status).toBe(HttpStatus.FORBIDDEN)
  })

  it('takes a whole report of the most rows', async () => {
    const rows = Array.from({ length: L.ROWS_MAX }, () => ({ ...ROW, note: 'ก'.repeat(200) }))
    const res = await create({
      days: 30,
      report: { ...REPORT, transactions: { count: 900, rows } },
    })
    expect(res.status).toBe(HttpStatus.CREATED)
  })

  it.each([
    ['another life', { days: 365, report: REPORT }],
    ['a field nobody asked for', { days: 7, report: { ...REPORT, walletName: 'เงินสด' } }],
    ['a colour that is not one', { days: 7, report: { ...REPORT, color: 'url(//x.example)' } }],
    ['a negative total', { days: 7, report: { ...REPORT, total: -1 } }],
    [
      'too many rows',
      {
        days: 7,
        report: {
          ...REPORT,
          transactions: { count: 501, rows: Array.from({ length: 501 }, () => ROW) },
        },
      },
    ],
    [
      'a wallet on a row',
      {
        days: 7,
        report: { ...REPORT, transactions: { count: 1, rows: [{ ...ROW, walletId: 'w' }] } },
      },
    ],
  ])('refuses %s (422)', async (_name, body) => {
    expect((await create(body)).status).toBe(HttpStatus.UNPROCESSABLE_ENTITY)
  })
})

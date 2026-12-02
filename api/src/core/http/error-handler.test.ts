import { afterEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/core/config'
import { AppError, BadRequestError, TooManyRequestsError } from '@/core/error'
import { logger } from '@/core/logger'
import { ERRORS, HttpStatus } from '@/shared/consts'
import { AppEnv } from '@/shared/types'
import type { AppResponse, ErrorDebugData } from '@/shared/types'
import { errorHandler } from './error-handler'
import type { Request, Response } from 'express'

const originalNodeEnv = env.NODE_ENV

const req = { method: 'GET', originalUrl: '/sharing/books/1' } as Request
const makeRes = () => {
  const status = vi.fn().mockReturnThis()
  const json = vi.fn()
  const set = vi.fn()
  const res = { status, json, set } as unknown as Response
  return { res, status, json, set }
}
const next = vi.fn<(err?: unknown) => void>()

type ErrorBody = AppResponse<ErrorDebugData> & { code?: string }
const bodyOf = (json: ReturnType<typeof makeRes>['json']) => (json.mock.calls[0] as [ErrorBody])[0]

afterEach(() => {
  env.NODE_ENV = originalNodeEnv
  vi.restoreAllMocks()
})

describe('errorHandler', () => {
  it('responds with an AppError status and message', () => {
    const { res, status, json } = makeRes()

    errorHandler(new AppError('bad input', HttpStatus.BAD_REQUEST), req, res, next)

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST)
    expect(bodyOf(json).message).toBe('bad input')
  })

  it('sends the client code beside the message', () => {
    const { res, json } = makeRes()

    errorHandler(new BadRequestError('Expired').withCode('OTP_EXPIRED'), req, res, next)

    expect(bodyOf(json)).toMatchObject({ message: 'Expired', code: 'OTP_EXPIRED' })
  })

  it('sets Retry-After for a rate-limit error', () => {
    const { res, status, set } = makeRes()

    errorHandler(new TooManyRequestsError(ERRORS.TOO_MANY_REQUESTS, 30), req, res, next)

    expect(status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS)
    expect(set).toHaveBeenCalledWith('Retry-After', '30')
  })

  it('adds { name, metadata, stack } as data in development', () => {
    env.NODE_ENV = AppEnv.DEVELOPMENT
    const { res, json } = makeRes()
    const error = new AppError('bad input', HttpStatus.BAD_REQUEST, { id: '1' })

    errorHandler(error, req, res, next)

    expect(bodyOf(json).data).toEqual({
      name: 'AppError',
      metadata: { id: '1' },
      stack: error.stack?.split('\n'),
    })
  })

  it('sends no data outside development', () => {
    env.NODE_ENV = AppEnv.PRODUCTION
    const { res, json } = makeRes()

    errorHandler(new AppError('bad input', HttpStatus.BAD_REQUEST, { id: '1' }), req, res, next)

    expect(bodyOf(json).data).toBeUndefined()
  })

  it('turns malformed JSON into a 400', () => {
    const { res, status, json } = makeRes()
    const error = Object.assign(new SyntaxError('Unexpected token } in JSON'), {
      type: 'entity.parse.failed',
    })

    errorHandler(error, req, res, next)

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST)
    expect(bodyOf(json).message).toBe(ERRORS.INVALID_JSON_BODY)
  })

  it('hides any other error behind a generic 500, even in production', () => {
    env.NODE_ENV = AppEnv.PRODUCTION
    const { res, status, json } = makeRes()

    errorHandler(new Error('connect ECONNREFUSED db.internal:5432'), req, res, next)

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR)
    expect(bodyOf(json).message).toBe(ERRORS.INTERNAL_SERVER_ERROR)
    expect(bodyOf(json).data).toBeUndefined()
  })

  it('logs a 4xx as warn with metadata, code and request info', () => {
    const log = vi.spyOn(logger, 'log')
    const { res } = makeRes()
    const error = new BadRequestError('bad input', { id: '1' }).withCode('OTP_INVALID')

    errorHandler(error, req, res, next)

    expect(log).toHaveBeenCalledWith('warn', 'bad input', {
      id: '1',
      code: 'OTP_INVALID',
      status: HttpStatus.BAD_REQUEST,
      method: req.method,
      url: req.originalUrl,
      stack: error.stack,
    })
  })

  it('logs anything else as error with its original message', () => {
    const log = vi.spyOn(logger, 'log')
    const { res } = makeRes()
    const error = new Error('connect ECONNREFUSED db.internal:5432')

    errorHandler(error, req, res, next)

    expect(log).toHaveBeenCalledWith('error', 'connect ECONNREFUSED db.internal:5432', {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      method: req.method,
      url: req.originalUrl,
      stack: error.stack,
    })
  })
})

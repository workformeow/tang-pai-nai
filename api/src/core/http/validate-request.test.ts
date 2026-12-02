import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { AppError } from '@/core/error'
import { HttpStatus } from '@/shared/consts'
import { validateRequest } from './validate-request'
import type { Request, Response } from 'express'

const makeReq = (overrides: Partial<Request> = {}): Request =>
  ({ body: {}, query: {}, params: {}, ...overrides }) as Request
const next = vi.fn<(err?: unknown) => void>()

/** What `fn` threw; fails the test if it didn't throw. */
const thrownBy = (fn: () => unknown): AppError => {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error('Expected a throw')
}

beforeEach(() => {
  next.mockClear()
})

describe('validateRequest', () => {
  it('replaces req.body with the parsed data and calls next()', () => {
    const schema = z.object({ email: z.string().trim().toLowerCase() })
    const req = makeReq({ body: { email: '  JANE@Example.com  ' } })

    validateRequest({ body: schema })(req, {} as Response, next)

    expect(req.body).toEqual({ email: 'jane@example.com' })
    expect(next).toHaveBeenCalledWith()
  })

  it('throws a 422 joining every issue message, leaving the body as it was', () => {
    const schema = z.object({
      email: z.string({ error: 'Email is required' }),
      password: z.string().min(8, 'Password must be at least 8 characters'),
    })
    const original = { password: 'short' }
    const req = makeReq({ body: original })

    const error = thrownBy(() => validateRequest({ body: schema })(req, {} as Response, next))

    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(HttpStatus.UNPROCESSABLE_ENTITY)
    expect(error.message).toBe('Email is required, Password must be at least 8 characters')
    expect(error.metadata).toEqual({ source: 'body' })
    expect(req.body).toBe(original)
    expect(next).not.toHaveBeenCalled()
  })

  it('replaces req.params and req.query with their parsed values', () => {
    const req = makeReq({ params: { id: '42' } })
    // Express 5 makes req.query a getter, so a plain assignment wouldn't stick.
    Object.defineProperty(req, 'query', { get: () => ({ page: '2' }), configurable: true })

    validateRequest({
      params: z.object({ id: z.coerce.number() }),
      query: z.object({ page: z.coerce.number() }),
    })(req, {} as Response, next)

    expect(req.params).toEqual({ id: 42 })
    expect(req.query).toEqual({ page: 2 })
    expect(next).toHaveBeenCalledWith()
  })

  it('keeps an earlier valid segment replaced when a later one fails', () => {
    const originalBody = { isActive: 'not-a-boolean' }
    const req = makeReq({ params: { id: '42' }, body: originalBody })

    const error = thrownBy(() =>
      validateRequest({
        params: z.object({ id: z.coerce.number() }),
        body: z.object({ isActive: z.boolean() }),
      })(req, {} as Response, next)
    )

    expect(req.params).toEqual({ id: 42 })
    expect(req.body).toBe(originalBody)
    expect(error.metadata).toEqual({ source: 'body' })
  })

  it('stops at the first invalid segment (params, then query, then body)', () => {
    const req = makeReq({ params: {}, body: {} })

    const error = thrownBy(() =>
      validateRequest({
        params: z.object({ id: z.string({ error: 'Id is required' }) }),
        body: z.object({ isActive: z.string({ error: 'isActive is required' }) }),
      })(req, {} as Response, next)
    )

    expect(error.message).toBe('Id is required')
    expect(error.metadata).toEqual({ source: 'params' })
  })
})

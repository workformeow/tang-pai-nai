import { describe, expect, it } from 'vitest'
import { ERRORS, HttpStatus } from '@/shared/constants'
import {
  AppError,
  BadRequestError,
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from './app-error'

describe('AppError', () => {
  it('defaults to 500 with no metadata and no code', () => {
    const error = new AppError(ERRORS.INTERNAL_SERVER_ERROR)

    expect(error.name).toBe('AppError')
    expect(error.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR)
    expect(error.message).toBe(ERRORS.INTERNAL_SERVER_ERROR)
    expect(error.metadata).toBeUndefined()
    expect(error.code).toBeUndefined()
  })

  it('keeps the given status, metadata and cause', () => {
    const cause = new Error('db down')
    const error = new AppError(ERRORS.BAD_REQUEST, HttpStatus.BAD_REQUEST, { id: 'a' }, { cause })

    expect(error.status).toBe(HttpStatus.BAD_REQUEST)
    expect(error.metadata).toEqual({ id: 'a' })
    expect(error.cause).toBe(cause)
  })

  it('sets the client code with withCode, on the same instance', () => {
    const error = new AppError(ERRORS.BAD_REQUEST, HttpStatus.BAD_REQUEST)

    expect(error.withCode('OTP_EXPIRED')).toBe(error)
    expect(error.code).toBe('OTP_EXPIRED')
  })
})

describe('domain errors', () => {
  it.each([
    [BadRequestError, HttpStatus.BAD_REQUEST],
    [UnauthorizedError, HttpStatus.UNAUTHORIZED],
    [ForbiddenError, HttpStatus.FORBIDDEN],
    [ConflictError, HttpStatus.CONFLICT],
    [GoneError, HttpStatus.GONE],
    [BusinessRuleError, HttpStatus.UNPROCESSABLE_ENTITY],
  ])('%o is an AppError with its own status, message and metadata', (ErrorClass, status) => {
    const error = new ErrorClass('Refused', { id: 'a' })

    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(ErrorClass.name)
    expect(error.status).toBe(status)
    expect(error.message).toBe('Refused')
    expect(error.metadata).toEqual({ id: 'a' })
  })

  it('NotFoundError names the resource in its message', () => {
    const error = new NotFoundError('Wallet', { id: 'a' })

    expect(error.status).toBe(HttpStatus.NOT_FOUND)
    expect(error.message).toBe(ERRORS.notFound('Wallet'))
  })

  it('TooManyRequestsError keeps how long to wait', () => {
    const error = new TooManyRequestsError(ERRORS.TOO_MANY_REQUESTS, 30)

    expect(error.status).toBe(HttpStatus.TOO_MANY_REQUESTS)
    expect(error.retryAfterSeconds).toBe(30)
  })
})

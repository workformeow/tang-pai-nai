import { describe, expect, it } from 'vitest'
import { ERRORS, HttpStatus } from '@/shared/constants'
import { AppError } from './app-error'
import { wrapUnexpected } from './wrap-unexpected'

describe('wrapUnexpected', () => {
  it('resolves with the value returned by fn when it succeeds', async () => {
    const result = await wrapUnexpected(async () => 'ok', { operation: 'test' })
    expect(result).toBe('ok')
  })

  it('rethrows an AppError from fn unchanged, without wrapping it', async () => {
    const original = new AppError('invalid credentials', HttpStatus.UNAUTHORIZED)

    await expect(
      wrapUnexpected(
        async () => {
          throw original
        },
        { operation: 'login' }
      )
    ).rejects.toBe(original)
  })

  it('wraps a non-AppError Error into a generic 500 AppError', async () => {
    await expect(
      wrapUnexpected(
        async () => {
          throw new Error('connection refused')
        },
        { operation: 'login' }
      )
    ).rejects.toMatchObject({
      message: ERRORS.INTERNAL_SERVER_ERROR,
      status: HttpStatus.INTERNAL_SERVER_ERROR,
    })
  })

  it('wraps a non-Error throw (e.g. a string) the same way', async () => {
    await expect(
      wrapUnexpected(
        async () => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw 'boom'
        },
        { operation: 'login' }
      )
    ).rejects.toMatchObject({
      message: ERRORS.INTERNAL_SERVER_ERROR,
      status: HttpStatus.INTERNAL_SERVER_ERROR,
    })
  })

  it('keeps the operation and metadata, and the original error as its cause', async () => {
    const original = new TypeError('bad shape')
    await expect(
      wrapUnexpected(
        async () => {
          throw original
        },
        { operation: 'login', metadata: { userId: 'user-1' } }
      )
    ).rejects.toMatchObject({
      metadata: { userId: 'user-1', operation: 'login' },
      cause: original,
    })
  })

  it('uses the custom message when provided, instead of the generic default', async () => {
    await expect(
      wrapUnexpected(
        async () => {
          throw new Error('boom')
        },
        { operation: 'login', message: 'Could not save session' }
      )
    ).rejects.toMatchObject({
      message: 'Could not save session',
    })
  })
})

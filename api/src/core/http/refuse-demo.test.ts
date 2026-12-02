import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpStatus } from '@/shared/constants'
import { DEMO_NOT_ALLOWED, refuseDemo } from './refuse-demo'
import type { Request, Response } from 'express'

const next = vi.fn<(err?: unknown) => void>()
const req = (userId?: string): Request =>
  ({ auth: userId ? { userId, sessionFamilyId: 'family' } : undefined }) as Request
const isDemo = async (userId: string) => Promise.resolve(userId === 'demo')

beforeEach(() => {
  next.mockClear()
})

describe('refuseDemo', () => {
  it('refuses a demo user with 403 DEMO_NOT_ALLOWED (demo rule 9)', async () => {
    await expect(refuseDemo(isDemo)(req('demo'), {} as Response, next)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
      code: DEMO_NOT_ALLOWED,
    })
    expect(next).not.toHaveBeenCalled()
  })

  it('lets anyone else through', async () => {
    await refuseDemo(isDemo)(req('someone'), {} as Response, next)

    expect(next).toHaveBeenCalledWith()
  })

  it('leaves a request without a caller to `authenticate`', async () => {
    await refuseDemo(isDemo)(req(), {} as Response, next)

    expect(next).toHaveBeenCalledWith()
  })

  it('lets a failed lookup reject, for Express to hand to the error handler', async () => {
    const failure = new Error('db down')

    await expect(
      refuseDemo(async () => Promise.reject(failure))(req('demo'), {} as Response, next)
    ).rejects.toBe(failure)
  })
})

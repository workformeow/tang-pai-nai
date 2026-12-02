import { Router } from 'express'
import { authenticate, requireCronSecret, validateRequest } from '@/core/http'
import { syncSchema } from './sync.schema'
import type { SyncController } from './sync.controller'

export const createSyncRouter = (syncController: SyncController, cronSecret?: string): Router => {
  const router = Router()

  router.get('/pull', authenticate, validateRequest(syncSchema.pull), syncController.pull)
  router.post('/push', authenticate, validateRequest(syncSchema.push), syncController.push)
  // Rule 9: the daily cleanup, called by Vercel Cron with `CRON_SECRET`.
  router.get('/cleanup', requireCronSecret(cronSecret), syncController.cleanup)

  return router
}

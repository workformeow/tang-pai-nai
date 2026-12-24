import { Router } from 'express'
import { authenticate, refuseDemo, validateRequest } from '@/core/http'
import { reportLinkSchema as s } from './report-link.schema'
import type { ReportLinkController } from './report-link.controller'

export const createReportLinkRouter = (
  c: ReportLinkController,
  isDemo: (userId: string) => Promise<boolean>
): Router => {
  const router = Router()

  // Public. A POST with the token in the body, because request logs keep the URL.
  router.post('/open', validateRequest(s.open), c.open)

  router.get('/', authenticate, c.list)
  router.post('/', authenticate, refuseDemo(isDemo), validateRequest(s.create), c.create)
  router.delete('/:id', authenticate, validateRequest(s.byId), c.remove)

  return router
}
